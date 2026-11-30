import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export interface GitHubUser {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
}

interface SealedSession {
  accessToken: string;
  user: GitHubUser;
  exp: number;
}

export const GH_COOKIE_NAME = 'loft_gh_session';

const globalForAuth = globalThis as typeof globalThis & { __loftSessionKey?: Buffer };

function getSigningKey(): Buffer {
  const envSecret = process.env.SESSION_SECRET || process.env.GITHUB_CLIENT_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (!globalForAuth.__loftSessionKey) {
    globalForAuth.__loftSessionKey = crypto.randomBytes(32);
  }
  return globalForAuth.__loftSessionKey;
}

export function isGitHubOAuthConfigured(): boolean {
  return Boolean(process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim());
}

export function getAppBaseUrl(): string {
  const raw = process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function createSignedState(): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + 10 * 60 * 1000;
  const payload = `${nonce}.${exp}`;
  const sig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifySignedState(state: string | null): boolean {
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

export function sealSession(session: Omit<SealedSession, 'exp'>): string {
  const payload: SealedSession = {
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

export function unsealSession(token: string | undefined | null): SealedSession | null {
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
    const parsed = JSON.parse(decrypted) as SealedSession;
    if (!parsed?.accessToken || !parsed?.user?.login || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getGitHubSessionFromRequest(req: NextRequest): SealedSession | null {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    const fromHeader = unsealSession(auth.slice(7).trim());
    if (fromHeader) return fromHeader;
  }
  const cookieToken = req.cookies.get(GH_COOKIE_NAME)?.value;
  return unsealSession(cookieToken);
}

export function setSessionCookie(res: NextResponse, sealedToken: string) {
  res.cookies.set(GH_COOKIE_NAME, sealedToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: 30 * 24 * 60 * 60
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(GH_COOKIE_NAME, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: 0
  });
}

export function isTrustedMutationRequest(req: NextRequest): boolean {
  if (req.headers.get('authorization')?.startsWith('Bearer ')) return true;
  if (req.headers.get('x-requested-with') === 'AnimeLoft') return true;
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}
