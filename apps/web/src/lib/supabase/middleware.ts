import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseConfig, sanitizeRedirectPath } from './config';

const CACHE_HEADERS = ['cache-control', 'expires', 'pragma'] as const;

export function copyResponseCookiesAndCacheHeaders(
  source: NextResponse,
  target: NextResponse
): NextResponse {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  for (const header of CACHE_HEADERS) {
    const value = source.headers.get(header);
    if (value) {
      target.headers.set(header, value);
    }
  }
  return target;
}

export function getSupabaseAppRole(claims: Record<string, unknown> | null | undefined): string {
  const appMeta = claims?.app_metadata;
  if (appMeta && typeof appMeta === 'object' && !Array.isArray(appMeta)) {
    const role = (appMeta as Record<string, unknown>).role;
    if (typeof role === 'string' && role.trim()) {
      return role.trim().toUpperCase();
    }
  }
  return 'CONSUMER';
}

export interface SupabaseMiddlewareSession {
  claims: Record<string, unknown> | null;
  response: NextResponse;
}

/**
 * Refreshes the Supabase session cookie using verified JWT claims (`getClaims`)
 * and returns the claims (if valid) alongside the cookie-updated NextResponse.
 */
export async function getSupabaseMiddlewareSession(
  request: NextRequest
): Promise<SupabaseMiddlewareSession | null> {
  const config = getSupabaseConfig();
  if (!config) {
    return null;
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        }
      },
    },
  });

  // Validate JWT signature & refresh near-expiry tokens via getClaims()
  const { data } = await supabase.auth.getClaims();
  const claims = (data?.claims as Record<string, unknown> | undefined) ?? null;
  return { claims, response: supabaseResponse };
}

/**
 * Refreshes the Supabase session cookie using verified JWT claims (`getClaims`)
 * and enforces authentication on protected `/iot-monitor` routes.
 */
export async function handleSupabaseAuthMiddleware(
  request: NextRequest
): Promise<NextResponse> {
  const session = await getSupabaseMiddlewareSession(request);
  if (!session) {
    return NextResponse.next();
  }

  const { claims, response: supabaseResponse } = session;
  const hasAuthenticatedUser = Boolean(
    claims && typeof claims.sub === 'string' && claims.sub.length > 0
  );
  const { pathname, search } = request.nextUrl;

  if (!hasAuthenticatedUser && pathname !== '/iot-monitor/login') {
    const loginUrl = new URL('/iot-monitor/login', request.url);
    const requestedPath = `${pathname}${search}`;
    if (requestedPath && requestedPath !== '/iot-monitor') {
      loginUrl.searchParams.set('next', requestedPath);
    }
    return copyResponseCookiesAndCacheHeaders(
      supabaseResponse,
      NextResponse.redirect(loginUrl)
    );
  }

  if (hasAuthenticatedUser && pathname === '/iot-monitor/login') {
    const nextTarget = sanitizeRedirectPath(
      request.nextUrl.searchParams.get('next'),
      '/iot-monitor'
    );
    return copyResponseCookiesAndCacheHeaders(
      supabaseResponse,
      NextResponse.redirect(new URL(nextTarget, request.url))
    );
  }

  return supabaseResponse;
}
