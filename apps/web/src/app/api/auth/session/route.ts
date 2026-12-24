import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminInstances } from '@/lib/firebase-admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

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
    const isDemoAuthAllowed =
      process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEMO_AUTH === 'true';

    let verifiedSessionRole = role;
    let verifiedId = id;
    let verifiedEmail = email;

    if (adminAuth && firebaseIdToken) {
      const decoded = await adminAuth.verifyIdToken(firebaseIdToken);
      verifiedId = decoded.uid;
      verifiedEmail = decoded.email || email;
      const claimRole = typeof decoded.role === 'string' ? decoded.role.toUpperCase() : undefined;
      if (
        claimRole === 'CONSUMER' ||
        claimRole === 'UTILITY_OFFICER' ||
        claimRole === 'ADMIN' ||
        claimRole === 'SUPER_ADMIN'
      ) {
        verifiedSessionRole = claimRole;
      } else if (!isDemoAuthAllowed) {
        verifiedSessionRole = 'CONSUMER';
      }
    } else if (!isDemoAuthAllowed) {
      const supabase = await createSupabaseServerClient();
      const sbClaims = supabase ? (await supabase.auth.getClaims()).data?.claims : null;
      if (!sbClaims?.sub) {
        return NextResponse.json(
          { error: 'Verified identity token is required in production' },
          { status: 401 }
        );
      }
      verifiedId = String(sbClaims.sub);
      verifiedEmail = typeof sbClaims.email === 'string' ? sbClaims.email : email;
      const appMeta = (sbClaims.app_metadata as Record<string, unknown> | undefined) || {};
      const sbRole = typeof appMeta.role === 'string' ? appMeta.role.toUpperCase() : 'CONSUMER';
      verifiedSessionRole =
        sbRole === 'UTILITY_OFFICER' || sbRole === 'ADMIN' || sbRole === 'SUPER_ADMIN'
          ? sbRole
          : 'CONSUMER';
    }

    const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
    const header = toBase64Url(JSON.stringify({ alg: 'none', typ: 'JWT' }));
    const payload = toBase64Url(
      JSON.stringify({ id: verifiedId, email: verifiedEmail, role: verifiedSessionRole, exp })
    );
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
