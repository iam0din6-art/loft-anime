import { NextRequest, NextResponse } from 'next/server';
import { getGitHubSessionFromRequest, isTrustedMutationRequest } from '@/lib/github-auth';

export const dynamic = 'force-dynamic';

const GIST_FILENAME = 'animeloft-library.json';
const GIST_DESCRIPTION = 'Anime Loft Library (Favorites & Continue Watching)';

export interface LibraryFav {
  id: number;
  title: string;
  cover: string;
  at: number;
}

export interface LibraryContinue {
  id: number;
  title: string;
  cover: string;
  ep: number;
  time?: number;
  duration?: number;
  updated: number;
}

interface GistItem {
  id: string;
  html_url: string;
  description: string | null;
  files: Record<string, { filename?: string; raw_url?: string; content?: string }>;
}

async function findLibraryGist(accessToken: string): Promise<GistItem | null> {
  const res = await fetch('https://api.github.com/gists?per_page=100', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Anime-Loft'
    },
    cache: 'no-store'
  });
  if (!res.ok) {
    throw new Error(`GitHub Gists API ${res.status}`);
  }
  const gists = (await res.json()) as GistItem[];
  return gists.find((g) => Boolean(g.files && g.files[GIST_FILENAME])) ?? null;
}

function sanitizeFavs(input: unknown): LibraryFav[] {
  if (!Array.isArray(input)) return [];
  const out: LibraryFav[] = [];
  const seen = new Set<number>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = Number(item.id);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    const title = typeof item.title === 'string' ? item.title.slice(0, 200) : `Anime #${id}`;
    const cover = typeof item.cover === 'string' && /^https?:\/\//i.test(item.cover) ? item.cover.slice(0, 500) : '';
    const at = typeof item.at === 'number' && Number.isFinite(item.at) ? item.at : Date.now();
    seen.add(id);
    out.push({ id, title, cover, at });
    if (out.length >= 1000) break;
  }
  return out;
}

function sanitizeContinue(input: unknown): Record<string, LibraryContinue> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out: Record<string, LibraryContinue> = {};
  const entries = Object.entries(input as Record<string, unknown>).slice(0, 200);
  for (const [key, raw] of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = Number(item.id || key);
    const ep = Number(item.ep);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(ep) || ep <= 0) continue;
    out[String(id)] = {
      id,
      title: typeof item.title === 'string' ? item.title.slice(0, 200) : `Anime #${id}`,
      cover: typeof item.cover === 'string' && /^https?:\/\//i.test(item.cover) ? item.cover.slice(0, 500) : '',
      ep,
      time: typeof item.time === 'number' && Number.isFinite(item.time) ? item.time : undefined,
      duration: typeof item.duration === 'number' && Number.isFinite(item.duration) ? item.duration : undefined,
      updated: typeof item.updated === 'number' && Number.isFinite(item.updated) ? item.updated : Date.now()
    };
  }
  return out;
}

export async function GET(req: NextRequest) {
  const session = getGitHubSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const gist = await findLibraryGist(session.accessToken);
    if (!gist) {
      return NextResponse.json({
        favs: [],
        continueWatching: {},
        gistId: null,
        gistUrl: null
      });
    }

    const detailRes = await fetch(`https://api.github.com/gists/${gist.id}`, {
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Anime-Loft'
      },
      cache: 'no-store'
    });
    if (!detailRes.ok) {
      return NextResponse.json({ error: 'Failed to read GitHub library' }, { status: 502 });
    }
    const detail = (await detailRes.json()) as GistItem;
    const content = detail.files?.[GIST_FILENAME]?.content;
    let parsed: { favs?: unknown; continueWatching?: unknown } = {};
    if (content) {
      try {
        parsed = JSON.parse(content) as { favs?: unknown; continueWatching?: unknown };
      } catch {
        parsed = {};
      }
    }

    return NextResponse.json({
      favs: sanitizeFavs(parsed.favs),
      continueWatching: sanitizeContinue(parsed.continueWatching),
      gistId: detail.id,
      gistUrl: detail.html_url
    });
  } catch {
    return NextResponse.json({ error: 'GitHub sync failed' }, { status: 502 });
  }
}

export async function PUT(req: NextRequest) {
  if (!isTrustedMutationRequest(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const session = getGitHubSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { favs?: unknown; continueWatching?: unknown };
    const favs = sanitizeFavs(body.favs);
    const continueWatching = sanitizeContinue(body.continueWatching);

    const payloadContent = JSON.stringify(
      {
        version: 1,
        updatedAt: new Date().toISOString(),
        favs,
        continueWatching
      },
      null,
      2
    );

    const existing = await findLibraryGist(session.accessToken);
    const endpoint = existing ? `https://api.github.com/gists/${existing.id}` : 'https://api.github.com/gists';
    const method = existing ? 'PATCH' : 'POST';

    const saveRes = await fetch(endpoint, {
      method,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'Anime-Loft'
      },
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        public: false,
        files: {
          [GIST_FILENAME]: { content: payloadContent }
        }
      })
    });

    if (!saveRes.ok) {
      return NextResponse.json({ error: 'Failed to save GitHub library' }, { status: 502 });
    }

    const saved = (await saveRes.json()) as GistItem;
    return NextResponse.json({
      ok: true,
      gistId: saved.id,
      gistUrl: saved.html_url,
      updatedAt: Date.now()
    });
  } catch {
    return NextResponse.json({ error: 'GitHub sync failed' }, { status: 502 });
  }
}
