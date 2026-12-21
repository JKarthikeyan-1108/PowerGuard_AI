import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import config from '../config';
import prisma from '../config/database';
import { analyticsService } from '../modules/analytics/analytics.service';
import { billingService } from '../modules/billing/billing.service';

describe('Analytics RBAC & Consumer Consumption History Aggregation', () => {
  const consumerToken = jwt.sign(
    { id: 'consumer-user-1', email: 'consumer@powerguard.io', role: 'CONSUMER' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );
  const officerToken = jwt.sign(
    { id: 'officer-user-1', email: 'officer@powerguard.io', role: 'UTILITY_OFFICER' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );

  beforeEach(() => {
    jest.spyOn(prisma.user, 'findUnique').mockImplementation(((args: any) => {
      const id = args?.where?.id;
      if (id === 'consumer-user-1') {
        return Promise.resolve({
          id: 'consumer-user-1',
          email: 'consumer@powerguard.io',
          firstName: 'Test',
          lastName: 'Consumer',
          status: 'ACTIVE',
          roles: [{ name: 'CONSUMER' }],
        });
      }
      if (id === 'officer-user-1') {
        return Promise.resolve({
          id: 'officer-user-1',
          email: 'officer@powerguard.io',
          firstName: 'Field',
          lastName: 'Officer',
          status: 'ACTIVE',
          roles: [{ name: 'UTILITY_OFFICER' }],
        });
      }
      return Promise.resolve(null);
    }) as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('forbids CONSUMER role from system-wide analytics endpoints (403) while allowing UTILITY_OFFICER', async () => {
    for (const path of [
      '/api/analytics/theft-heatmap',
      '/api/analytics/theft-alerts',
      '/api/analytics/forecast',
      '/api/analytics/utility/charts',
    ]) {
      const res = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${consumerToken}`);
      expect(res.status).toBe(403);
    }

    jest.spyOn(prisma.meter, 'findMany').mockResolvedValue([]);
    const officerRes = await request(app)
      .get('/api/analytics/theft-heatmap')
      .set('Authorization', `Bearer ${officerToken}`);
    expect(officerRes.status).toBe(200);
    expect(officerRes.body.success).toBe(true);
  });

  it('scopes getDashboardOverview strictly to consumer-owned metrics for CONSUMER callers', async () => {
    jest.spyOn(prisma.consumerProfile, 'findUnique').mockResolvedValue({
      id: 'cons-1',
      userId: 'consumer-user-1',
      meters: [{ id: 'meter-1' }],
    } as any);
    jest.spyOn(prisma.alert, 'count').mockResolvedValue(2);
    jest.spyOn(prisma.theftPrediction, 'count').mockResolvedValue(0);
    jest.spyOn(billingService, 'predictCycleEBill').mockResolvedValue({
      telemetry: { consumedKwh: 145.5 },
      prediction: {
        dailyAverageKwh: 4.85,
        predictedBill: { totalInr: 470 },
      },
    } as any);

    const systemMeterCountSpy = jest.spyOn(prisma.meter, 'count');
    const systemConsumerCountSpy = jest.spyOn(prisma.consumerProfile, 'count');

    const res = await request(app)
      .get('/api/analytics/overview')
      .set('Authorization', `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalMeters).toBe(1);
    expect(res.body.data.totalConsumers).toBe(1);
    expect(res.body.data.activeAlerts).toBe(2);
    expect(res.body.data.highRiskTheftsLast30Days).toBe(0);
    expect(res.body.data.totalConsumptionLast30Days).toBe(145.5);
    expect(res.body.data.predictedBill).toBe(470);
    expect(systemMeterCountSpy).not.toHaveBeenCalled();
    expect(systemConsumerCountSpy).not.toHaveBeenCalled();
  });

  it('aggregates consumer consumption history chronologically by YYYY-MM-DD using cumulative deltas', async () => {
    const findManySpy = jest.spyOn(prisma.meterReading, 'findMany').mockResolvedValue([
      {
        meterId: 'm1',
        value: 0,
        cumulativeKwh: 100,
        timestamp: new Date('2026-11-09T10:00:00.000Z'),
      },
      {
        meterId: 'm1',
        value: 0,
        cumulativeKwh: 112.5,
        timestamp: new Date('2026-11-10T10:00:00.000Z'),
      },
      {
        meterId: 'm1',
        value: 0,
        cumulativeKwh: 120,
        timestamp: new Date('2026-12-09T10:00:00.000Z'),
      },
    ] as any);

    const history = await analyticsService.getConsumerConsumptionHistory('cons-1');

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          isDuplicate: false,
        }),
      })
    );
    expect(history).toEqual([
      { day: '2026-11-09', usage: 0 },
      { day: '2026-11-10', usage: 12.5 },
      { day: '2026-12-09', usage: 7.5 },
    ]);
  });
});
