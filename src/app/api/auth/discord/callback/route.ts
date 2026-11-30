import { NextRequest, NextResponse } from 'next/server';
import {
  getDiscordAppBaseUrl,
  getDiscordAvatarUrl,
  isDiscordOAuthConfigured,
  sealDiscordSession,
  setDiscordSessionCookie,
  verifyDiscordSignedState,
  type DiscordUser
} from '@/lib/discord-auth';

export const dynamic = 'force-dynamic';

function htmlResponse(scriptPayload: Record<string, unknown>, message: string, status = 200) {
  const safeJson = JSON.stringify(scriptPayload).replace(/</g, '\\u003c');
  const safeMsg = message.replace(/[<>&"']/g, '');
  const html = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Anime Loft — Discord</title></head>
  <body style="font-family:system-ui,sans-serif;background:#03080f;color:#f3feff;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <div>
      <p>${safeMsg}</p>
      <script>
        (function () {
          var payload = ${safeJson};
          if (window.opener) {
            window.opener.postMessage(payload, '*');
            window.close();
          } else {
            window.location.href = '/';
          }
        })();
      </script>
    </div>
  </body>
</html>`;

  return new NextResponse(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

export async function GET(req: NextRequest) {
  if (!isDiscordOAuthConfigured()) {
    return htmlResponse(
      { type: 'DISCORD_OAUTH_ERROR', error: 'Not configured' },
      'Discord OAuth is not configured.',
      500
    );
  }

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const errParam = req.nextUrl.searchParams.get('error');

  if (errParam) {
    return htmlResponse({ type: 'DISCORD_OAUTH_ERROR', error: errParam }, 'Authorization cancelled.', 400);
  }

  if (!code || !verifyDiscordSignedState(state)) {
    return htmlResponse(
      { type: 'DISCORD_OAUTH_ERROR', error: 'Invalid state' },
      'Invalid or expired authorization state.',
      400
    );
  }

  const redirectUri = `${getDiscordAppBaseUrl(req)}/api/auth/discord/callback`;

  try {
    const body = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID!.trim(),
      client_secret: process.env.DISCORD_CLIENT_SECRET!.trim(),
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri
    });

    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json'
      },
      body: body.toString()
    });

    const tokenJson = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      return htmlResponse(
        { type: 'DISCORD_OAUTH_ERROR', error: tokenJson.error || 'Token exchange failed' },
        'Could not complete Discord sign-in.',
        400
      );
    }

    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: 'application/json'
      }
    });

    if (!userRes.ok) {
      return htmlResponse(
        { type: 'DISCORD_OAUTH_ERROR', error: 'Profile fetch failed' },
        'Could not load Discord profile.',
        400
      );
    }

    const rawUser = (await userRes.json()) as {
      id: string;
      username: string;
      global_name?: string | null;
      avatar?: string | null;
    };

    const user: DiscordUser = {
      id: rawUser.id,
      username: rawUser.username,
      global_name: rawUser.global_name ?? null,
      avatar: rawUser.avatar ?? null,
      avatar_url: getDiscordAvatarUrl(rawUser.id, rawUser.avatar ?? null)
    };

    const sealed = sealDiscordSession({ accessToken: tokenJson.access_token, user });
    const res = htmlResponse(
      { type: 'DISCORD_OAUTH_SUCCESS', sessionToken: sealed, user },
      'Discord connected. You can close this window.'
    );
    setDiscordSessionCookie(res, sealed);
    return res;
  } catch {
    return htmlResponse(
      { type: 'DISCORD_OAUTH_ERROR', error: 'Unexpected error' },
      'Discord sign-in failed.',
      500
    );
  }
}
