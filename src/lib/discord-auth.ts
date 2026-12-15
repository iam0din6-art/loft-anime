import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export interface DiscordUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
  avatar_url: string;
}

interface SealedDiscordSession {
  accessToken: string;
  user: DiscordUser;
  exp: number;
}

export const DISCORD_COOKIE_NAME = 'loft_discord_session';

const globalForDiscord = globalThis as typeof globalThis & { __loftDiscordSessionKey?: Buffer };

function getSigningKey(): Buffer {
  const envSecret = process.env.SESSION_SECRET || process.env.DISCORD_CLIENT_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(`discord:${envSecret}`).digest();
  }
  if (!globalForDiscord.__loftDiscordSessionKey) {
    globalForDiscord.__loftDiscordSessionKey = crypto.randomBytes(32);
  }
  return globalForDiscord.__loftDiscordSessionKey;
}

export function isDiscordOAuthConfigured(): boolean {
  return Boolean(process.env.DISCORD_CLIENT_ID?.trim() && process.env.DISCORD_CLIENT_SECRET?.trim());
}

export function getDiscordAppBaseUrl(req?: NextRequest): string {
  const configured = process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (configured?.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (req) {
    const fwdHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
    const fwdProto = req.headers.get('x-forwarded-proto') || 'https';
    if (fwdHost && !fwdHost.startsWith('localhost') && !fwdHost.startsWith('127.0.0.1')) {
      return `${fwdProto}://${fwdHost}`.replace(/\/+$/, '');
    }
    if (req.nextUrl?.origin && !req.nextUrl.origin.includes('localhost:3000')) {
      return req.nextUrl.origin.replace(/\/+$/, '');
    }
  }
  const cfUrl = process.env.CF_PAGES_URL || process.env.WORKERS_CI_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (cfUrl?.trim()) {
    const clean = cfUrl.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `https://${clean}`;
  }
  return 'http://localhost:3000';
}

export function getDiscordAvatarUrl(id: string, avatar: string | null): string {
  if (avatar) {
    const ext = avatar.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/avatars/${id}/${avatar}.${ext}?size=128`;
  }
  try {
    const idx = Number((BigInt(id) >> BigInt(22)) % BigInt(6));
    return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
  } catch {
    return 'https://cdn.discordapp.com/embed/avatars/0.png';
  }
}

export function createDiscordSignedState(): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + 10 * 60 * 1000;
  const payload = `${nonce}.${exp}`;
  const sig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyDiscordSignedState(state: string | null): boolean {
  if (!state) return false;
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  if (!nonce || !expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const payload = `${nonce}.${expStr}`;
  const expected = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('hex');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function sealDiscordSession(session: Omit<SealedDiscordSession, 'exp'>): string {
  const payload: SealedDiscordSession = {
    ...session,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000
  };
  const key = getSigningKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function unsealDiscordSession(token: string | undefined | null): SealedDiscordSession | null {
  if (!token) return null;
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const data = raw.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', getSigningKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as SealedDiscordSession;
    if (!parsed?.accessToken || !parsed?.user?.id || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getDiscordSessionFromRequest(req: NextRequest): SealedDiscordSession | null {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    const fromHeader = unsealDiscordSession(auth.slice(7).trim());
    if (fromHeader) return fromHeader;
  }
  const cookieToken = req.cookies.get(DISCORD_COOKIE_NAME)?.value;
  return unsealDiscordSession(cookieToken);
}

export function setDiscordSessionCookie(res: NextResponse, sealedToken: string) {
  res.cookies.set(DISCORD_COOKIE_NAME, sealedToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: 30 * 24 * 60 * 60
  });
}

export function clearDiscordSessionCookie(res: NextResponse) {
  res.cookies.set(DISCORD_COOKIE_NAME, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: 0
  });
}
