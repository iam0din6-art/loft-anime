import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const EXPIRED = 'Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';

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

  const res = NextResponse.json(
    { ok: true, enabled },
    { headers: { 'Cache-Control': 'no-store' } }
  );

  // Always expire legacy/non-partitioned variants so no stale loft_nsfw=1 cookie survives.
  res.headers.append('Set-Cookie', `loft_nsfw=; Path=/; ${EXPIRED}`);
  if (isHttps) {
    res.headers.append('Set-Cookie', `loft_nsfw=; Path=/; ${EXPIRED}; SameSite=Lax`);
    res.headers.append('Set-Cookie', `loft_nsfw=; Path=/; ${EXPIRED}; SameSite=None; Secure`);
    if (enabled) {
      res.headers.append(
        'Set-Cookie',
        'loft_nsfw=1; Path=/; Max-Age=31536000; SameSite=None; Secure; Partitioned'
      );
    } else {
      res.headers.append(
        'Set-Cookie',
        `loft_nsfw=; Path=/; ${EXPIRED}; SameSite=None; Secure; Partitioned`
      );
    }
  } else if (enabled) {
    res.headers.append('Set-Cookie', 'loft_nsfw=1; Path=/; Max-Age=31536000; SameSite=Lax');
  } else {
    res.headers.append('Set-Cookie', `loft_nsfw=; Path=/; ${EXPIRED}; SameSite=Lax`);
  }

  return res;
}
