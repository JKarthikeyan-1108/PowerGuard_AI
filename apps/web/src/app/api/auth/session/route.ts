import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminInstances } from '@/lib/firebase-admin';

const SessionSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  role: z.enum(['CONSUMER', 'UTILITY_OFFICER', 'ADMIN', 'SUPER_ADMIN']),
  firebaseIdToken: z.string().optional(),
});

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function isSecureRequest(req: NextRequest): boolean {
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol;
  return proto.startsWith('https');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid session payload' }, { status: 400 });
    }

    const { id, email, role, firebaseIdToken } = parsed.data;
    const { adminAuth } = getAdminInstances();

    // Verify Firebase token server-side when Admin SDK credentials are configured
    if (adminAuth && firebaseIdToken) {
      await adminAuth.verifyIdToken(firebaseIdToken);
    }

    const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
    const header = toBase64Url(JSON.stringify({ alg: 'none', typ: 'JWT' }));
    const payload = toBase64Url(JSON.stringify({ id, email, role, exp }));
    const token = `${header}.${payload}.session`;

    const res = NextResponse.json({ success: true });
    res.cookies.set('access_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecureRequest(req),
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    res.cookies.set('pg_local_session', '1', {
      httpOnly: false,
      sameSite: 'lax',
      secure: isSecureRequest(req),
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Failed to create session' }, { status: 401 });
  }
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ success: true });
  res.cookies.set('access_token', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
    maxAge: 0,
  });
  res.cookies.set('pg_local_session', '', {
    httpOnly: false,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
    maxAge: 0,
  });
  return res;
}
