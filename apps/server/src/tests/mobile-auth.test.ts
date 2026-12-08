import request from 'supertest';
import app from '../app';
import { authService } from '../modules/auth/auth.service';
import prisma from '../config/database';
import jwt from 'jsonwebtoken';
import config from '../config';
import * as firebaseAuthModule from '../middleware/firebaseAuth';

describe('Mobile Bearer Auth Controller & CSRF Exemption', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns accessToken and refreshToken in body only when X-Client-Platform: android is set', async () => {
    jest.spyOn(authService, 'login').mockResolvedValue({
      accessToken: 'mob-access-123',
      refreshToken: 'mob-refresh-456',
      user: {
        id: 'u1',
        email: 'consumer@powerguard.io',
        firstName: 'Alice',
        lastName: 'Anderson',
        role: 'CONSUMER',
        avatar: null,
        consumerProfile: null,
        utilityOfficer: null,
      } as any,
    });

    const webRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'consumer@powerguard.io', password: 'password123' });
    expect(webRes.status).toBe(200);
    expect(webRes.body.data.accessToken).toBeUndefined();
    expect(webRes.body.data.refreshToken).toBeUndefined();

    const androidRes = await request(app)
      .post('/api/auth/login')
      .set('X-Client-Platform', 'android')
      .send({ email: 'consumer@powerguard.io', password: 'password123' });
    expect(androidRes.status).toBe(200);
    expect(androidRes.body.data.accessToken).toBe('mob-access-123');
    expect(androidRes.body.data.refreshToken).toBe('mob-refresh-456');
  });

  it('accepts refreshToken in JSON body for android clients', async () => {
    jest.spyOn(authService, 'refreshAccessToken').mockResolvedValue({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('X-Client-Platform', 'android')
      .send({ refreshToken: 'old-refresh' });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBe('new-access');
    expect(res.body.data.refreshToken).toBe('new-refresh');
  });

  it('allows Bearer logout from android without cookie CSRF while still enforcing CSRF for browser cookies', async () => {
    const token = jwt.sign({ id: 'u1', email: 'c@pg.io', role: 'CONSUMER' }, config.jwt.secret);
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'u1',
      email: 'c@pg.io',
      roles: [{ name: 'CONSUMER' }],
      firstName: 'Alice',
      lastName: 'Anderson',
      status: 'ACTIVE',
      organizationId: null,
    } as any);
    jest.spyOn(authService, 'logout').mockResolvedValue(undefined);

    const browserCookieLogout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`access_token=${token}`]);
    expect(browserCookieLogout.status).toBe(403);

    const androidLogout = await request(app)
      .post('/api/auth/logout')
      .set('X-Client-Platform', 'android')
      .set('Authorization', `Bearer ${token}`)
      .send({ refreshToken: 'mob-refresh-456' });
    expect(androidLogout.status).toBe(200);
    expect(androidLogout.body.success).toBe(true);
  });

  it('supports authenticated Bearer self-service account deletion via DELETE /api/auth/me', async () => {
    const token = jwt.sign({ id: 'u1', email: 'c@pg.io', role: 'CONSUMER' }, config.jwt.secret);
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'u1',
      email: 'c@pg.io',
      roles: [{ name: 'CONSUMER' }],
      firstName: 'Alice',
      lastName: 'Anderson',
      status: 'ACTIVE',
      organizationId: null,
    } as any);
    jest.spyOn(authService, 'deleteMyAccount').mockResolvedValue({
      deleted: true,
      mode: 'deleted',
      message: 'Account and personal data permanently deleted.',
    });

    const res = await request(app)
      .delete('/api/auth/me')
      .set('X-Client-Platform', 'android')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.deleted).toBe(true);
  });

  it('verifies Firebase ID tokens and resolves role from database rather than client headers', async () => {
    jest.spyOn(firebaseAuthModule, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb-uid-123',
      email: 'consumer@powerguard.io',
    });
    jest.spyOn(prisma.user, 'findFirst').mockResolvedValue({
      id: 'db-u-1',
      email: 'consumer@powerguard.io',
      roles: [{ name: 'CONSUMER' }],
      firstName: 'Alice',
      lastName: 'Anderson',
      status: 'ACTIVE',
      organizationId: null,
    } as any);
    jest.spyOn(authService, 'getProfile').mockResolvedValue({
      id: 'db-u-1',
      email: 'consumer@powerguard.io',
      firstName: 'Alice',
      lastName: 'Anderson',
      role: 'CONSUMER',
    } as any);

    const res = await request(app)
      .get('/api/auth/profile')
      .set('X-Client-Platform', 'android')
      .set('X-User-Role', 'ADMIN')
      .set('Authorization', 'Bearer firebase.rs256.token');

    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('CONSUMER');
  });

  it('reports 503 DATABASE_UNAVAILABLE when MySQL is unreachable on protected or login endpoints', async () => {
    jest.spyOn(firebaseAuthModule, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb-uid-123',
      email: 'consumer@powerguard.io',
    });
    const dbErr = new Error("Can't reach database server at `localhost:3306`");
    dbErr.name = 'PrismaClientInitializationError';
    jest.spyOn(prisma.user, 'findFirst').mockRejectedValue(dbErr);

    const protectedRes = await request(app)
      .get('/api/auth/profile')
      .set('X-Client-Platform', 'android')
      .set('Authorization', 'Bearer firebase.rs256.token');

    expect(protectedRes.status).toBe(503);
    expect(protectedRes.body.code).toBe('DATABASE_UNAVAILABLE');

    jest.spyOn(authService, 'login').mockRejectedValue(dbErr);
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'consumer@powerguard.io', password: 'password123' });

    expect(loginRes.status).toBe(503);
    expect(loginRes.body.code).toBe('DATABASE_UNAVAILABLE');
  });
});
