import { NextRequest, NextResponse } from 'next/server';
import {
  getAppBaseUrl,
  isGitHubOAuthConfigured,
  sealSession,
  setSessionCookie,
  verifySignedState,
  type GitHubUser
} from '@/lib/github-auth';

export const dynamic = 'force-dynamic';

function htmlResponse(scriptPayload: Record<string, unknown>, message: string, status = 200) {
  const safeJson = JSON.stringify(scriptPayload).replace(/</g, '\\u003c');
  const safeMsg = message.replace(/[<>&"']/g, '');
  const html = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Anime Loft — GitHub</title></head>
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
  if (!isGitHubOAuthConfigured()) {
    return htmlResponse({ type: 'GITHUB_OAUTH_ERROR', error: 'Not configured' }, 'GitHub OAuth is not configured.', 500);
  }

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const errParam = req.nextUrl.searchParams.get('error');

  if (errParam) {
    return htmlResponse({ type: 'GITHUB_OAUTH_ERROR', error: errParam }, 'Authorization cancelled.', 400);
  }

  if (!code || !verifySignedState(state)) {
    return htmlResponse({ type: 'GITHUB_OAUTH_ERROR', error: 'Invalid state' }, 'Invalid or expired authorization state.', 400);
  }

  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID!,
        client_secret: process.env.GITHUB_CLIENT_SECRET!,
        code,
        redirect_uri: `${getAppBaseUrl()}/api/auth/github/callback`
      })
    });

    const tokenJson = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      return htmlResponse(
        { type: 'GITHUB_OAUTH_ERROR', error: tokenJson.error || 'Token exchange failed' },
        'Could not complete GitHub sign-in.',
        400
      );
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Anime-Loft'
      }
    });

    if (!userRes.ok) {
      return htmlResponse({ type: 'GITHUB_OAUTH_ERROR', error: 'Profile fetch failed' }, 'Could not load GitHub profile.', 400);
    }

    const rawUser = (await userRes.json()) as GitHubUser;
    const user: GitHubUser = {
      id: rawUser.id,
      login: rawUser.login,
      name: rawUser.name,
      avatar_url: rawUser.avatar_url,
      html_url: rawUser.html_url
    };

    const sealed = sealSession({ accessToken: tokenJson.access_token, user });
    const res = htmlResponse(
      { type: 'GITHUB_OAUTH_SUCCESS', sessionToken: sealed, user },
      'GitHub connected. You can close this window.'
    );
    setSessionCookie(res, sealed);
    return res;
  } catch {
    return htmlResponse({ type: 'GITHUB_OAUTH_ERROR', error: 'Unexpected error' }, 'GitHub sign-in failed.', 500);
  }
}
