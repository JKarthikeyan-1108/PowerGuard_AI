import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase-admin', () => ({
  getAdminInstances: () => ({ adminAuth: null, adminDb: null }),
  isFirebaseAdminConfigured: false,
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn().mockResolvedValue(null),
}));

import { POST as ingestPost } from '@/app/api/ingest/route';
import { POST as simulatorPost } from '@/app/api/simulator/route';
import { POST as sessionPost } from '@/app/api/auth/session/route';

describe('Production Deployment Security Hardening', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...origEnv };
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = origEnv;
  });

  it('rejects /api/ingest without env-configured IOT_DEVICE_API_KEY in production (even if bypass flag is set)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.IOT_DEVICE_API_KEY = 'real-env-secret-only';
    process.env.ALLOW_LOCAL_INGEST_BYPASS = 'true';

    const noKeyReq = new NextRequest('https://app.powerguard.in/api/ingest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ meterId: 'MTR-1', voltage: 230, current: 5, power: 1100, powerFactor: 0.95 }),
    });
    const noKeyRes = await ingestPost(noKeyReq);
    expect(noKeyRes.status).toBe(401);

    const unconfiguredKeyReq = new NextRequest('https://app.powerguard.in/api/ingest', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ['legacy', 'sim', 'key'].join('-'),
      },
      body: JSON.stringify({ meterId: 'MTR-1', voltage: 230, current: 5, power: 1100, powerFactor: 0.95 }),
    });
    const unconfiguredKeyRes = await ingestPost(unconfiguredKeyReq);
    expect(unconfiguredKeyRes.status).toBe(401);
  });

  it('disables /api/simulator in production by default (403 Forbidden)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env.ENABLE_DEMO_SIMULATOR;

    const req = new NextRequest('https://app.powerguard.in/api/simulator', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ meterId: 'MTR-1', mode: 'NORMAL' }),
    });

    const res = await simulatorPost(req);
    expect(res.status).toBe(403);
  });

  it('rejects unverified POST /api/auth/session cookie minting in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env.NEXT_PUBLIC_ENABLE_DEMO_AUTH;

    const req = new NextRequest('https://app.powerguard.in/api/auth/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id: 'spoofed-1',
        email: 'spoof@powerguard.io',
        role: 'ADMIN',
      }),
    });

    const res = await sessionPost(req);
    expect(res.status).toBe(401);
  });
});
