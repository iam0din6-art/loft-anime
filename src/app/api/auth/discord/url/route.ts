import { NextRequest, NextResponse } from 'next/server';
import {
  createDiscordSignedState,
  getDiscordAppBaseUrl,
  isDiscordOAuthConfigured
} from '@/lib/discord-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const callbackUrl = `${getDiscordAppBaseUrl(req)}/api/auth/discord/callback`;

  if (!isDiscordOAuthConfigured()) {
    return NextResponse.json({
      configured: false,
      callbackUrl
    });
  }

  const state = createDiscordSignedState();
  const params = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID!.trim(),
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'identify',
    state
  });

  return NextResponse.json({
    configured: true,
    url: `https://discord.com/oauth2/authorize?${params.toString()}`,
    callbackUrl
  });
}
