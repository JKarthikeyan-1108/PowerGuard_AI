import { NextRequest, NextResponse } from 'next/server';

/**
 * Resolves the Express backend origin when configured or in local development.
 */
export function getExpressBackendUrl(): string | null {
  const configured = (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_SERVER_URL ||
    (process.env.NODE_ENV === 'development'
      ? process.env.LOCAL_BACKEND_URL || 'http://localhost:4000'
      : '')
  ).trim();

  if (!configured) return null;
  return configured.replace(/\/+$/, '');
}

/**
 * Checks whether the incoming Next.js request carries an authenticated demo/session cookie
 * or Bearer token before allowing fallback read/write access when Express/MySQL is offline.
 */
export function hasAuthenticatedSession(req: NextRequest): boolean {
  const hasLocalCookie = req.cookies.get('pg_local_session')?.value === '1';
  const hasAccessToken = Boolean(req.cookies.get('access_token')?.value);
  const authHeader = req.headers.get('authorization');
  const hasBearer = Boolean(authHeader && authHeader.startsWith('Bearer ') && authHeader.length > 10);
  return hasLocalCookie || hasAccessToken || hasBearer;
}

/**
 * Proxies an API request to Express when available and healthy (< 500).
 * Returns null when Express is unconfigured, unreachable, or returns 5xx (e.g., MySQL offline)
 * so routes can cleanly fall back to the shared Firestore/in-memory demo pipeline.
 */
export async function tryProxyToExpress(
  req: NextRequest,
  expressPath: string,
  init?: { method?: string; body?: string }
): Promise<NextResponse | null> {
  const backendUrl = getExpressBackendUrl();
  if (!backendUrl) return null;

  const targetUrl = `${backendUrl}${expressPath}`;
  if (targetUrl === req.nextUrl.toString()) return null;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  const cookie = req.headers.get('cookie');
  if (cookie) headers.cookie = cookie;

  const authorization = req.headers.get('authorization');
  if (authorization) headers.authorization = authorization;

  const csrfToken = req.headers.get('x-csrf-token');
  if (csrfToken) headers['x-csrf-token'] = csrfToken;

  if (init?.body) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const upstream = await fetch(targetUrl, {
      method: init?.method || req.method,
      headers,
      body: init?.body,
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    // If MySQL/Prisma is down (503) or upstream errored (5xx), allow standalone fallback
    if (upstream.status >= 500) {
      return null;
    }

    const contentType = upstream.headers.get('content-type') || 'application/json';
    const text = await upstream.text();

    // If local demo cookie is active alongside an unauthenticated Express session on fallback mode,
    // allow local fallback when Express rejects purely due to missing DB user session
    if (upstream.status === 401 && req.cookies.get('pg_local_session')?.value === '1') {
      return null;
    }

    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': contentType },
    });
  } catch {
    return null;
  }
}
