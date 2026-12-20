import { getCloudflareContext } from '@opennextjs/cloudflare';
import { NextRequest, NextResponse } from 'next/server';
import { getDiscordAppBaseUrl, getDiscordSessionFromRequest } from '@/lib/discord-auth';

export const dynamic = 'force-dynamic';

const DAILY_POINT_LIMIT = 20;

type LeaderboardRow = {
  nickname: string;
  points: number;
};

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function getDatabase(): Promise<LeaderboardD1Database | null> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return env.LEADERBOARD_DB ?? null;
  } catch {
    return null;
  }
}

async function getPublicBoard(db: LeaderboardD1Database): Promise<LeaderboardRow[]> {
  const result = await db
    .prepare(
      `SELECT u.nickname, COUNT(e.discord_id) AS points
       FROM leaderboard_users u
       LEFT JOIN leaderboard_events e ON e.discord_id = u.discord_id
       GROUP BY u.discord_id
       ORDER BY points DESC, u.nickname_key ASC
       LIMIT 50`
    )
    .all<LeaderboardRow>();

  return result.results ?? [];
}

export async function GET(req: NextRequest) {
  try {
    const db = await getDatabase();
    if (!db) return jsonError('leaderboard_unavailable', 503);

    const session = getDiscordSessionFromRequest(req);
    const board = await getPublicBoard(db);
    const participant = session
      ? await db
          .prepare(
            `SELECT u.nickname, COUNT(e.discord_id) AS points
             FROM leaderboard_users u
             LEFT JOIN leaderboard_events e ON e.discord_id = u.discord_id
             WHERE u.discord_id = ?
             GROUP BY u.discord_id`
          )
          .bind(session.user.id)
          .first<LeaderboardRow>()
      : null;

    return NextResponse.json(
      { board, participant: participant ? { joined: true, ...participant } : { joined: false } },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Leaderboard read failed', error);
    return jsonError('leaderboard_unavailable', 503);
  }
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  let allowedOrigin: string;
  try {
    allowedOrigin = new URL(getDiscordAppBaseUrl(req)).origin;
  } catch {
    return jsonError('invalid_site_origin', 500);
  }
  if (!origin || origin !== allowedOrigin) return jsonError('invalid_origin', 403);

  const session = getDiscordSessionFromRequest(req);
  if (!session) return jsonError('discord_login_required', 401);

  let body: Record<string, unknown>;
  try {
    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).byteLength > 2048) {
      return jsonError('request_too_large', 413);
    }
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonError('invalid_request', 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError('invalid_request', 400);
  }

  try {
    const db = await getDatabase();
    if (!db) return jsonError('leaderboard_unavailable', 503);

    if (body.action === 'join') {
      if (typeof body.nickname !== 'string') return jsonError('invalid_nickname', 400);
      const nickname = body.nickname.normalize('NFKC').trim();
      const nicknameLength = [...nickname].length;
      if (
        nicknameLength < 2 ||
        nicknameLength > 24 ||
        /[\u0000-\u001f\u007f]/u.test(nickname)
      ) {
        return jsonError('invalid_nickname', 400);
      }

      try {
        await db
          .prepare(
            `INSERT INTO leaderboard_users (discord_id, nickname, nickname_key, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(discord_id) DO UPDATE SET
               nickname = excluded.nickname,
               nickname_key = excluded.nickname_key,
               updated_at = excluded.updated_at`
          )
          .bind(session.user.id, nickname, nickname.toLowerCase(), Date.now(), Date.now())
          .run();
      } catch (error) {
        if (error instanceof Error && /unique constraint failed/i.test(error.message)) {
          return jsonError('nickname_taken', 409);
        }
        throw error;
      }

      return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (body.action === 'leave') {
      await db.batch([
        db.prepare('DELETE FROM leaderboard_events WHERE discord_id = ?').bind(session.user.id),
        db.prepare('DELETE FROM leaderboard_users WHERE discord_id = ?').bind(session.user.id)
      ]);
      return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (body.action === 'claim') {
      if (body.mediaType !== 'anime' && body.mediaType !== 'manga') {
        return jsonError('invalid_media_type', 400);
      }
      if (!Number.isInteger(body.mediaId) || Number(body.mediaId) < 1) {
        return jsonError('invalid_media_id', 400);
      }
      if (typeof body.unitKey !== 'string') return jsonError('invalid_unit', 400);
      const unitPattern =
        body.mediaType === 'anime'
          ? /^episode:[1-9]\d{0,3}$/
          : /^chapter:[A-Za-z0-9:_-]{1,128}$/;
      if (!unitPattern.test(body.unitKey)) return jsonError('invalid_unit', 400);

      const member = await db
        .prepare('SELECT 1 AS joined FROM leaderboard_users WHERE discord_id = ?')
        .bind(session.user.id)
        .first<{ joined: number }>();
      if (!member) return jsonError('leaderboard_join_required', 403);

      const values = [session.user.id, body.mediaType, Number(body.mediaId), body.unitKey] as const;
      const existing = await db
        .prepare(
          `SELECT 1 AS found FROM leaderboard_events
           WHERE discord_id = ? AND media_type = ? AND media_id = ? AND unit_key = ?`
        )
        .bind(...values)
        .first<{ found: number }>();
      if (existing) {
        return NextResponse.json(
          { ok: true, awarded: false, reason: 'already_counted' },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const now = Date.now();
      const dayStart = now - (now % 86_400_000);
      const inserted = await db
        .prepare(
          `INSERT INTO leaderboard_events (discord_id, media_type, media_id, unit_key, created_at)
           SELECT ?, ?, ?, ?, ?
           WHERE (SELECT COUNT(*) FROM leaderboard_events WHERE discord_id = ? AND created_at >= ?) < ?
           ON CONFLICT DO NOTHING`
        )
        .bind(...values, now, session.user.id, dayStart, DAILY_POINT_LIMIT)
        .run();

      if (!inserted.meta.changes) {
        const duplicate = await db
          .prepare(
            `SELECT 1 AS found FROM leaderboard_events
             WHERE discord_id = ? AND media_type = ? AND media_id = ? AND unit_key = ?`
          )
          .bind(...values)
          .first<{ found: number }>();
        if (duplicate) {
          return NextResponse.json(
            { ok: true, awarded: false, reason: 'already_counted' },
            { headers: { 'Cache-Control': 'no-store' } }
          );
        }
        return jsonError('daily_limit_reached', 429);
      }

      return NextResponse.json(
        { ok: true, awarded: true },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return jsonError('invalid_action', 400);
  } catch (error) {
    console.error('Leaderboard update failed', error);
    return jsonError('leaderboard_unavailable', 503);
  }
}
