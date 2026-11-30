import { NextResponse } from 'next/server';
import { createSignedState, getAppBaseUrl, isGitHubOAuthConfigured } from '@/lib/github-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isGitHubOAuthConfigured()) {
    return NextResponse.json({
      configured: false,
      callbackUrl: `${getAppBaseUrl()}/api/auth/github/callback`
    });
  }

  const redirectUri = `${getAppBaseUrl()}/api/auth/github/callback`;
  const state = createSignedState();

  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID!,
    redirect_uri: redirectUri,
    scope: 'read:user gist',
    state
  });

  return NextResponse.json({
    configured: true,
    url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    callbackUrl: redirectUri
  });
}
