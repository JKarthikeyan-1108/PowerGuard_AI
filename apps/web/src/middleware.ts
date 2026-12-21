import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  copyResponseCookiesAndCacheHeaders,
  getSupabaseAppRole,
  getSupabaseMiddlewareSession,
  handleSupabaseAuthMiddleware,
} from '@/lib/supabase/middleware';

const SUPABASE_ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

function matchesRoutePrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

// Routes that don't require authentication (and redirect authenticated users away)
const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'];

// Legal / compliance / public showcase pages always accessible regardless of auth state
const OPEN_POLICY_PATHS = ['/', '/landing', '/privacy', '/account-deletion'];

// Role-based route mapping — where each role's dashboard lives
const ROLE_ROUTES: Record<string, string> = {
  CONSUMER: '/consumer',
  UTILITY_OFFICER: '/utility',
  ADMIN: '/admin',
  SUPER_ADMIN: '/super-admin',
};

// Role hierarchy for access control
// Higher index = more privileged
const ROLE_HIERARCHY: Record<string, number> = {
  CONSUMER: 1,
  UTILITY_OFFICER: 2,
  ADMIN: 3,
  SUPER_ADMIN: 4,
};

// Route prefixes and the minimum role level required
const PROTECTED_ROUTE_LEVELS: { prefix: string; minLevel: number }[] = [
  { prefix: '/super-admin', minLevel: 4 },    // Super Admin only
  { prefix: '/admin', minLevel: 3 },          // Admin only
  { prefix: '/utility', minLevel: 2 },         // Utility + Admin
  { prefix: '/consumer', minLevel: 1 },        // Consumer + Utility + Admin
];

/**
 * Decode a JWT payload without verification.
 * The backend independently verifies the token — this is only for
 * routing hints in the middleware edge runtime.
 */
function decodeJwtPayload(token: string): { id: string; email: string; role: string; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const payload = parts[1];
    // Base64url decode
    const decoded = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Handle PowerGuard Supabase IoT routes independently of Express/Firebase session cookies
  if (pathname.startsWith('/supabase-auth')) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/iot-monitor')) {
    return handleSupabaseAuthMiddleware(request);
  }

  // Skip static files, API routes, and Next.js internals
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/favicon') ||
    pathname.includes('.') ||
    OPEN_POLICY_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))
  ) {
    return NextResponse.next();
  }

  // Read access_token from HttpOnly cookie
  const accessToken = request.cookies.get('access_token')?.value;
  let session: { role: string; userId: string; exp: number } | null = null;

  if (accessToken) {
    const payload = decodeJwtPayload(accessToken);
    if (payload && payload.exp) {
      // Check if token is expired (exp is in seconds)
      const now = Math.floor(Date.now() / 1000);
      if (payload.exp > now) {
        session = {
          role: payload.role,
          userId: payload.id,
          exp: payload.exp,
        };
      }
    }
  }

  const isAuthenticated = !!session;
  const isPublicPath = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  // Unauthenticated Express user trying to access protected routes:
  // allow Supabase Auth sessions on /consumer/billing and /admin/billing (role-gated).
  if (!isAuthenticated && !isPublicPath && pathname !== '/') {
    if (matchesRoutePrefix(pathname, '/consumer/billing') || matchesRoutePrefix(pathname, '/admin/billing')) {
      const sbSession = await getSupabaseMiddlewareSession(request);
      const hasSbUser = Boolean(
        sbSession?.claims &&
          typeof sbSession.claims.sub === 'string' &&
          sbSession.claims.sub.length > 0
      );

      if (sbSession && hasSbUser) {
        if (matchesRoutePrefix(pathname, '/admin/billing')) {
          const appRole = getSupabaseAppRole(sbSession.claims);
          if (!SUPABASE_ADMIN_ROLES.has(appRole)) {
            return copyResponseCookiesAndCacheHeaders(
              sbSession.response,
              NextResponse.redirect(new URL('/consumer/billing', request.url))
            );
          }
        }
        return sbSession.response;
      }

      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      const redirectRes = NextResponse.redirect(loginUrl);
      return sbSession
        ? copyResponseCookiesAndCacheHeaders(sbSession.response, redirectRes)
        : redirectRes;
    }

    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Authenticated user visiting login/register → redirect to their dashboard
  if (isAuthenticated && isPublicPath) {
    const dashboardUrl = new URL(ROLE_ROUTES[session!.role] || '/consumer', request.url);
    return NextResponse.redirect(dashboardUrl);
  }

  // Root path → redirect based on auth state
  if (pathname === '/') {
    if (isAuthenticated) {
      const dashboardUrl = new URL(ROLE_ROUTES[session!.role] || '/consumer', request.url);
      return NextResponse.redirect(dashboardUrl);
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Role-based access control for dashboard routes
  if (isAuthenticated && session) {
    const userLevel = ROLE_HIERARCHY[session.role] || 0;

    for (const { prefix, minLevel } of PROTECTED_ROUTE_LEVELS) {
      if (pathname.startsWith(prefix)) {
        if (userLevel < minLevel) {
          // Insufficient privileges → redirect to user's own dashboard
          const correctDashboard = new URL(ROLE_ROUTES[session.role] || '/consumer', request.url);
          return NextResponse.redirect(correctDashboard);
        }
        break;
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     */
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
  ],
};
