import { NextRequest, NextResponse } from 'next/server';
import {
  clearDiscordSessionCookie,
  getDiscordAppBaseUrl,
  getDiscordSessionFromRequest,
  isDiscordOAuthConfigured
} from '@/lib/discord-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getDiscordSessionFromRequest(req);
  return NextResponse.json({
    configured: isDiscordOAuthConfigured(),
    callbackUrl: `${getDiscordAppBaseUrl(req)}/api/auth/discord/callback`,
    user: session?.user ?? null
  });
}

export async function POST() {
  const res = NextResponse.json({ ok: true });
  clearDiscordSessionCookie(res);
  return res;
}
