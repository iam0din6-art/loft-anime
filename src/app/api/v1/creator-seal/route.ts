import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function signCreatorProof(secret: string, label: string): Promise<string> {
  const payload = btoa(JSON.stringify({ r: 'creator', n: label.slice(0, 32) }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const sigBytes = new Uint8Array(sigBuf);
  let bin = '';
  for (let i = 0; i < sigBytes.length; i += 1) bin += String.fromCharCode(sigBytes[i]);
  const sig = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `LC1.${payload}.${sig}`;
}

async function verifyCreatorProof(secret: string, token: string): Promise<boolean> {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'LC1') return false;
  const [, payload, providedSig] = parts;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const sigBytes = new Uint8Array(sigBuf);
  let bin = '';
  for (let i = 0; i < sigBytes.length; i += 1) bin += String.fromCharCode(sigBytes[i]);
  const expectedSig = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return timingSafeEqualStr(expectedSig, providedSig);
}

export async function GET(req: NextRequest) {
  const secret = process.env.LOFT_CREATOR_KEY?.trim() || '';
  const verifyToken = req.nextUrl.searchParams.get('verify')?.trim() || '';
  if (!verifyToken) {
    return NextResponse.json(
      { configured: Boolean(secret), valid: false },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (!secret) {
    return NextResponse.json(
      { configured: false, valid: false },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const valid = await verifyCreatorProof(secret, verifyToken).catch(() => false);
  return NextResponse.json(
    { configured: true, valid },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  const secret = process.env.LOFT_CREATOR_KEY?.trim() || '';
  if (!secret) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        error: 'LOFT_CREATOR_KEY is not configured on the server.'
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { key?: string; label?: string } = {};
  try {
    body = (await req.json()) as { key?: string; label?: string };
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  const provided = typeof body.key === 'string' ? body.key.trim() : '';
  if (!provided || !timingSafeEqualStr(provided, secret)) {
    return NextResponse.json(
      { ok: false, configured: true, error: 'Invalid creator key' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 32) : 'Criador';
  const token = await signCreatorProof(secret, label);
  return NextResponse.json(
    { ok: true, configured: true, token, label },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
