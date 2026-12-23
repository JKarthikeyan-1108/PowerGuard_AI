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

  it('prefers PORT over SERVER_PORT when loading config', () => {
    process.env.PORT = '10000';
    process.env.SERVER_PORT = '4000';
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const loaded = require('../config').default;
      expect(loaded.port).toBe(10000);
    });
  });

  it('fails fast in production when JWT or CSRF secrets are missing or insecure', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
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

  it('exposes public /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
