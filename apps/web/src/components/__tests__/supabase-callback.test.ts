import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { exchangeCodeForSessionMock, createSupabaseServerClientMock } = vi.hoisted(() => {
  const exchangeCodeForSessionMock = vi.fn();
  const createSupabaseServerClientMock = vi.fn();
  return { exchangeCodeForSessionMock, createSupabaseServerClientMock };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: createSupabaseServerClientMock,
}));

import { GET } from '@/app/supabase-auth/callback/route';

describe('Supabase OAuth Callback Route (x-forwarded-host validation)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...origEnv };
    vi.stubEnv('NODE_ENV', 'production');
    createSupabaseServerClientMock.mockResolvedValue({
      auth: { exchangeCodeForSession: exchangeCodeForSessionMock },
    });
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = origEnv;
  });

  it('ignores spoofed x-forwarded-host and falls back to request origin', async () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.powerguard.in';
    const req = new Request('https://internal.powerguard.in/supabase-auth/callback?code=abc&next=/consumer/billing', {
      headers: { 'x-forwarded-host': 'evil-phishing.com' },
    });

    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://internal.powerguard.in/consumer/billing');
  });

  it('allows x-forwarded-host matching NEXT_PUBLIC_APP_URL or ALLOWED_REDIRECT_HOSTS', async () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.powerguard.in';
    process.env.ALLOWED_REDIRECT_HOSTS = 'portal.powerguard.in, edge.powerguard.in:8443';

    const req1 = new Request('http://127.0.0.1:3000/supabase-auth/callback?code=abc&next=/iot-monitor', {
      headers: { 'x-forwarded-host': 'app.powerguard.in' },
    });
    const res1 = await GET(req1);
    expect(res1.headers.get('location')).toBe('https://app.powerguard.in/iot-monitor');

    const req2 = new Request('http://127.0.0.1:3000/supabase-auth/callback?code=abc&next=/consumer/billing', {
      headers: { 'x-forwarded-host': 'portal.powerguard.in, internal-proxy.local' },
    });
    const res2 = await GET(req2);
    expect(res2.headers.get('location')).toBe('https://portal.powerguard.in/consumer/billing');
  });

  it('sanitizes malicious next parameter even with trusted host', async () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.powerguard.in';
    const req = new Request(
      'http://127.0.0.1:3000/supabase-auth/callback?code=abc&next=/%09/evil.com',
      {
        headers: { 'x-forwarded-host': 'app.powerguard.in' },
      }
    );

    const res = await GET(req);
    expect(res.headers.get('location')).toBe('https://app.powerguard.in/iot-monitor');
  });

  it('redirects to /iot-monitor/login?error=auth_callback_failed when code exchange fails', async () => {
    exchangeCodeForSessionMock.mockResolvedValueOnce({ error: new Error('invalid_code') });
    const req = new Request('https://app.powerguard.in/supabase-auth/callback?code=bad', {
      headers: { 'x-forwarded-host': 'evil.com' },
    });

    const res = await GET(req);
    expect(res.headers.get('location')).toBe(
      'https://app.powerguard.in/iot-monitor/login?error=auth_callback_failed'
    );
  });
});
