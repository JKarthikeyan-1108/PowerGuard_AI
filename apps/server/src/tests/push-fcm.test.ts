import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import config from '../config';
import prisma from '../config/database';
import { notificationsService } from '../modules/notifications/notifications.service';

describe('FCM Token Registration Endpoint', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('registers mobile FCM token for authenticated user', async () => {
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
    const spy = jest.spyOn(notificationsService, 'registerFcmToken').mockResolvedValue({} as any);

    const res = await request(app)
      .post('/api/notifications/fcm-token')
      .set('Authorization', `Bearer ${token}`)
      .send({ fcmToken: 'fcm-device-token-xyz' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(spy).toHaveBeenCalledWith('u1', 'fcm-device-token-xyz');
  });

  it('rejects missing fcmToken with 400', async () => {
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

    const res = await request(app)
      .post('/api/notifications/fcm-token')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
