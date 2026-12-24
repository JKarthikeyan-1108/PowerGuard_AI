import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import prisma from '../config/database';
import config from '../config';

describe('Deployment config & Socket.IO auth hardening', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults port to 3000 when PORT and SERVER_PORT are unset and prefers PORT over SERVER_PORT', () => {
    const { resolveServerPort } = require('../config');
    expect(resolveServerPort({})).toBe(3000);
    expect(resolveServerPort({ NODE_ENV: 'production', SERVER_PORT: '4000' })).toBe(3000);
    expect(resolveServerPort({ PORT: '10000', SERVER_PORT: '4000' })).toBe(10000);

    process.env.PORT = '10000';
    process.env.SERVER_PORT = '4000';
    jest.isolateModules(() => {
      const loaded = require('../config').default;
      expect(loaded.port).toBe(10000);
    });
  });

  it('fails fast in production when JWT or CSRF secrets are missing or insecure', () => {
    const { resolveRequiredSecret } = require('../config');
    expect(() =>
      resolveRequiredSecret('JWT_SECRET', undefined, 'dev-secret-change-in-production', true)
    ).toThrow(/JWT_SECRET/);
    expect(() =>
      resolveRequiredSecret(
        'CSRF_SECRET',
        'dev-csrf-secret-change-in-production',
        'dev-csrf-secret-change-in-production',
        true
      )
    ).toThrow(/CSRF_SECRET/);
    expect(
      resolveRequiredSecret('JWT_SECRET', 'strong-prod-secret-value-123456', 'dev-secret-change-in-production', true)
    ).toBe('strong-prod-secret-value-123456');
  });

  it('issues a short-lived socket JWT from GET /api/auth/socket-token when authenticated', async () => {
    const token = jwt.sign(
      { id: 'user-sock-1', email: 'sock@powerguard.io', role: 'UTILITY_OFFICER' },
      config.jwt.secret,
      { expiresIn: '15m' }
    );
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'user-sock-1',
      email: 'sock@powerguard.io',
      firstName: 'Sock',
      lastName: 'User',
      status: 'ACTIVE',
      roles: [{ name: 'UTILITY_OFFICER' }],
    } as any);

    const res = await request(app)
      .get('/api/auth/socket-token')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const decoded = jwt.verify(res.body.token, config.jwt.secret) as { id: string; scope: string };
    expect(decoded.id).toBe('user-sock-1');
    expect(decoded.scope).toBe('socket');
  });

  it('exposes public /health and /api/health', async () => {
    const rootRes = await request(app).get('/health');
    expect(rootRes.status).toBe(200);
    expect(rootRes.body.status).toBe('ok');

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
