import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getSupabaseConfig, sanitizeRedirectPath } from '@/lib/supabase/config';

const { getClaimsMock, createServerClientMock } = vi.hoisted(() => {
  const getClaimsMock = vi.fn();
  const createServerClientMock = vi.fn();
  return { getClaimsMock, createServerClientMock };
});

vi.mock('@supabase/ssr', () => ({
  createServerClient: createServerClientMock,
}));

import { handleSupabaseAuthMiddleware } from '@/lib/supabase/middleware';
import { middleware } from '@/middleware';

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('Supabase Auth Config & Protected Route Middleware', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...origEnv };
  });

  afterEach(() => {
    process.env = origEnv;
  });

  it('resolves Supabase config from publishable key first, then anon key fallback', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect(getSupabaseConfig()).toBeNull();

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://egvgaohplvjrldfkhlkq.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    expect(getSupabaseConfig()).toEqual({
      url: 'https://egvgaohplvjrldfkhlkq.supabase.co',
      key: 'anon-key',
    });

    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_123';
    expect(getSupabaseConfig()).toEqual({
      url: 'https://egvgaohplvjrldfkhlkq.supabase.co',
      key: 'sb_publishable_123',
    });
  });

  it('sanitizes redirect targets to safe relative paths only and rejects control chars', () => {
    expect(sanitizeRedirectPath('/iot-monitor/devices')).toBe('/iot-monitor/devices');
    expect(sanitizeRedirectPath('/iot-monitor/devices?tab=alerts')).toBe(
      '/iot-monitor/devices?tab=alerts'
    );
    expect(sanitizeRedirectPath('//evil.com')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath('/iot-monitor\\evil')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath('/\t/evil.com')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath('/iot-monitor\r\n/evil')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath('/iot-monitor\u0000evil')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath('/iot-monitor\u007fevil')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath('https://evil.com')).toBe('/iot-monitor');
    expect(sanitizeRedirectPath(undefined)).toBe('/iot-monitor');
  });

  it('redirects unauthenticated requests on /iot-monitor/devices to login with next param and preserves cache headers', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://egvgaohplvjrldfkhlkq.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_123';

    createServerClientMock.mockImplementation(
      (
        _url: string,
        _key: string,
        opts: {
          cookies: {
            setAll: (
              cookies: Array<{ name: string; value: string; options?: Record<string, unknown> }>,
              headers?: Record<string, string>
            ) => void;
          };
        }
      ) => ({
        auth: {
          getClaims: async () => {
            opts.cookies.setAll(
              [{ name: 'sb-test', value: 'cleared', options: { path: '/' } }],
              { 'Cache-Control': 'private, no-cache, no-store', Pragma: 'no-cache' }
            );
            return getClaimsMock();
          },
        },
      })
    );

    getClaimsMock.mockResolvedValueOnce({ data: null, error: null });

    const req = new NextRequest('http://localhost:3000/iot-monitor/devices?tab=alerts');
    const res = await handleSupabaseAuthMiddleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      'http://localhost:3000/iot-monitor/login?next=%2Fiot-monitor%2Fdevices%3Ftab%3Dalerts'
    );
    expect(res.headers.get('cache-control')).toBe('private, no-cache, no-store');
    expect(res.headers.get('pragma')).toBe('no-cache');
    expect(res.cookies.get('sb-test')?.value).toBe('cleared');
  });

  it('requires claims.sub consistently on /iot-monitor routes', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://egvgaohplvjrldfkhlkq.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_123';

    createServerClientMock.mockImplementation(() => ({
      auth: { getClaims: getClaimsMock },
    }));

    getClaimsMock.mockResolvedValueOnce({
      data: { claims: { email: 'nosub@powerguard.in' } },
      error: null,
    });

    const req = new NextRequest('http://localhost:3000/iot-monitor');
    const res = await handleSupabaseAuthMiddleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/iot-monitor/login');
  });

  it('redirects signed-in users away from /iot-monitor/login to safe next path', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://egvgaohplvjrldfkhlkq.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_123';

    createServerClientMock.mockImplementation(() => ({
      auth: {
        getClaims: getClaimsMock,
      },
    }));

    getClaimsMock.mockResolvedValueOnce({
      data: { claims: { sub: 'user-123', email: 'test@powerguard.in' } },
      error: null,
    });

    const req = new NextRequest('http://localhost:3000/iot-monitor/login?next=%2Fiot-monitor%2Falerts');
    const res = await handleSupabaseAuthMiddleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/iot-monitor/alerts');
  });

  it('allows verified Supabase user on /consumer/billing without Express cookie and enforces ADMIN role via app_metadata on /admin/billing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://egvgaohplvjrldfkhlkq.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_123';

    createServerClientMock.mockImplementation(() => ({
      auth: { getClaims: getClaimsMock },
    }));

    // 1. Authenticated Supabase consumer allowed on /consumer/billing
    getClaimsMock.mockResolvedValueOnce({
      data: { claims: { sub: 'sb-user-1', app_metadata: { role: 'CONSUMER' } } },
      error: null,
    });
    const consumerReq = new NextRequest('http://localhost:3000/consumer/billing');
    const consumerRes = await middleware(consumerReq);
    expect(consumerRes.status).toBe(200);

    // 2. Spoofed user_metadata.role=ADMIN (without app_metadata.role=ADMIN) on /admin/billing is redirected to /consumer/billing
    getClaimsMock.mockResolvedValueOnce({
      data: {
        claims: {
          sub: 'sb-user-1',
          user_metadata: { role: 'ADMIN' },
          app_metadata: { role: 'CONSUMER' },
        },
      },
      error: null,
    });
    const nonAdminReq = new NextRequest('http://localhost:3000/admin/billing');
    const nonAdminRes = await middleware(nonAdminReq);
    expect(nonAdminRes.status).toBe(307);
    expect(nonAdminRes.headers.get('location')).toBe('http://localhost:3000/consumer/billing');

    // 3. Verified app_metadata.role=ADMIN allowed on /admin/billing
    getClaimsMock.mockResolvedValueOnce({
      data: { claims: { sub: 'sb-admin-1', app_metadata: { role: 'ADMIN' } } },
      error: null,
    });
    const adminReq = new NextRequest('http://localhost:3000/admin/billing');
    const adminRes = await middleware(adminReq);
    expect(adminRes.status).toBe(200);

    // 4. Unauthenticated user on /consumer/billing redirects to /login
    getClaimsMock.mockResolvedValueOnce({ data: null, error: null });
    const unauthReq = new NextRequest('http://localhost:3000/consumer/billing');
    const unauthRes = await middleware(unauthReq);
    expect(unauthRes.status).toBe(307);
    expect(unauthRes.headers.get('location')).toBe(
      'http://localhost:3000/login?callbackUrl=%2Fconsumer%2Fbilling'
    );
  });

  it('preserves Express access_token role routing on /admin/billing and /consumer/billing', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const consumerJwt = makeJwt({ id: 'u1', email: 'c@pg.in', role: 'CONSUMER', exp });
    const adminJwt = makeJwt({ id: 'a1', email: 'a@pg.in', role: 'ADMIN', exp });

    const consumerToAdmin = new NextRequest('http://localhost:3000/admin/billing', {
      headers: { cookie: `access_token=${consumerJwt}` },
    });
    const res1 = await middleware(consumerToAdmin);
    expect(res1.status).toBe(307);
    expect(res1.headers.get('location')).toBe('http://localhost:3000/consumer');

    const adminToAdmin = new NextRequest('http://localhost:3000/admin/billing', {
      headers: { cookie: `access_token=${adminJwt}` },
    });
    const res2 = await middleware(adminToAdmin);
    expect(res2.status).toBe(200);
  });
});
