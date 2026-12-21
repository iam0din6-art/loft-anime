import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let enabled = false;
  try {
    const body = (await req.json()) as { enabled?: unknown };
    enabled = body?.enabled === true;
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '');
  const isHttps = proto === 'https';
  const maxAge = enabled ? 31536000 : 0;
  const attrs = isHttps
    ? 'Path=/; SameSite=None; Secure; Partitioned'
    : 'Path=/; SameSite=Lax';

  const res = NextResponse.json(
    { ok: true, enabled },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  res.headers.append('Set-Cookie', `loft_nsfw=${enabled ? '1' : '0'}; Max-Age=${maxAge}; ${attrs}`);
  return res;
}
