import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookie,
  getAppBaseUrl,
  getGitHubSessionFromRequest,
  isGitHubOAuthConfigured
} from '@/lib/github-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getGitHubSessionFromRequest(req);
  return NextResponse.json({
    configured: isGitHubOAuthConfigured(),
    callbackUrl: `${getAppBaseUrl()}/api/auth/github/callback`,
    user: session?.user ?? null
  });
}

export async function POST() {
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
