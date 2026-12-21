import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import prisma from '../config/database';
import config, { parseCorsOrigins, resolveStartupFeatures } from '../config';

describe('Express Routes, RBAC & Error Handling', () => {
  const adminToken = jwt.sign(
    { id: 'admin-1', email: 'admin@powerguard.io', role: 'ADMIN' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );
  const consumerToken = jwt.sign(
    { id: 'consumer-1', email: 'consumer@powerguard.io', role: 'CONSUMER' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('serves health, monitoring liveness, and clean 404 responses', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const live = await request(app).get('/api/monitoring/health/live');
    expect(live.status).toBe(200);
    expect(live.body.status).toBe('ok');

    const notFound = await request(app).get('/api/nonexistent-endpoint');
    expect(notFound.status).toBe(404);
    expect(notFound.body.success).toBe(false);
  });

  it('returns 400 Invalid JSON payload on malformed JSON bodies', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{broken-json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: 'Invalid JSON payload',
    });
  });

  it('enforces auth and role-based access control on monitoring & system endpoints', async () => {
    const unauth = await request(app).get('/api/monitoring/system');
    expect(unauth.status).toBe(401);

    jest.spyOn(prisma.user, 'findUnique').mockImplementation(((args: any) => {
      if (args?.where?.id === 'consumer-1') {
        return Promise.resolve({
          id: 'consumer-1',
          email: 'consumer@powerguard.io',
          roles: [{ name: 'CONSUMER' }],
          firstName: 'Alice',
          lastName: 'Anderson',
          status: 'ACTIVE',
          organizationId: null,
        }) as any;
      }
      return Promise.resolve({
        id: 'admin-1',
        email: 'admin@powerguard.io',
        roles: [{ name: 'ADMIN' }],
        firstName: 'Grid',
        lastName: 'Admin',
        status: 'ACTIVE',
        organizationId: null,
      }) as any;
    }) as any);

    const forbiddenMonitoring = await request(app)
      .get('/api/monitoring/system')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(forbiddenMonitoring.status).toBe(403);

    const forbiddenSystem = await request(app)
      .get('/api/system/settings')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(forbiddenSystem.status).toBe(403);

    const okSystem = await request(app)
      .get('/api/monitoring/system')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okSystem.status).toBe(200);
    expect(okSystem.body.success).toBe(true);

    const okMetrics = await request(app)
      .get('/api/monitoring/api-metrics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okMetrics.status).toBe(200);
    expect(okMetrics.body.success).toBe(true);
  });

  it('validates copilot messages and serves contextual mock responses without DB crash', async () => {
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'consumer-1',
      email: 'consumer@powerguard.io',
      roles: [{ name: 'CONSUMER' }],
      firstName: 'Alice',
      lastName: 'Anderson',
      status: 'ACTIVE',
      organizationId: null,
    } as any);
    jest.spyOn(prisma.consumerProfile, 'findUnique').mockResolvedValue(null);

    const bad = await request(app)
      .post('/api/copilot/chat')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ message: '   ' });
    expect(bad.status).toBe(400);

    const ok = await request(app)
      .post('/api/copilot/chat')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ message: 'Why is my electricity bill high?' });
    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(typeof ok.body.response).toBe('string');
  });

  it('handles missing request bodies cleanly without destructuring 500 crashes', async () => {
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'consumer-1',
      email: 'consumer@powerguard.io',
      roles: [{ name: 'CONSUMER' }],
      firstName: 'Alice',
      lastName: 'Anderson',
      status: 'ACTIVE',
      organizationId: null,
    } as any);

    const fcmMissing = await request(app)
      .post('/api/notifications/fcm-token')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(fcmMissing.status).toBe(400);

    const readingMissing = await request(app)
      .post('/api/meters/reading')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(readingMissing.status).toBe(400);

    const reportBad = await request(app)
      .post('/api/reports/schedule')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(reportBad.status).toBe(400);

    const reportOk = await request(app)
      .post('/api/reports/schedule')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ frequency: 'WEEKLY' });
    expect(reportOk.status).toBe(200);
    expect(reportOk.body.success).toBe(true);
  });

  it('parses multi-origin CORS lists and gates optional MQTT/legacy scheduler cleanly', () => {
    expect(parseCorsOrigins(undefined)).toBe('http://localhost:3000');
    expect(parseCorsOrigins('https://powerguard.vercel.app')).toBe('https://powerguard.vercel.app');
    expect(parseCorsOrigins(' https://powerguard.vercel.app , http://localhost:3000 ')).toEqual([
      'https://powerguard.vercel.app',
      'http://localhost:3000',
    ]);

    expect(
      resolveStartupFeatures({ NODE_ENV: 'production', MQTT_BROKER_URL: 'mqtt://localhost:1883' })
    ).toEqual({ enableMqtt: false, enableLegacyScheduler: false });

    expect(
      resolveStartupFeatures({
        NODE_ENV: 'production',
        MQTT_BROKER_URL: 'mqtts://broker.hivemq.com:8883',
        ENABLE_LEGACY_SCHEDULER: 'true',
      })
    ).toEqual({ enableMqtt: true, enableLegacyScheduler: true });
  });
});
