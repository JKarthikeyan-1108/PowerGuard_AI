import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import prisma from '../config/database';
import config from '../config';
import { aiService } from '../services/ai.service';

describe('TNPDCL Billing Routes, Consumer Authorization & Tariff Immutability', () => {
  const adminToken = jwt.sign(
    { id: 'admin-1', email: 'admin@powerguard.io', role: 'ADMIN' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );
  const consumerToken = jwt.sign(
    { id: 'user-owner-1', email: 'owner@powerguard.io', role: 'CONSUMER' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );
  const otherConsumerToken = jwt.sign(
    { id: 'user-other-2', email: 'other@powerguard.io', role: 'CONSUMER' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );

  beforeEach(() => {
    jest.spyOn(prisma.user, 'findUnique').mockImplementation(((args: any) => {
      const id = args?.where?.id;
      if (id === 'admin-1') {
        return Promise.resolve({
          id: 'admin-1',
          email: 'admin@powerguard.io',
          firstName: 'Admin',
          lastName: 'User',
          status: 'ACTIVE',
          roles: [{ name: 'ADMIN' }],
        });
      }
      if (id === 'user-owner-1') {
        return Promise.resolve({
          id: 'user-owner-1',
          email: 'owner@powerguard.io',
          firstName: 'Owner',
          lastName: 'Consumer',
          status: 'ACTIVE',
          roles: [{ name: 'CONSUMER' }],
        });
      }
      if (id === 'user-other-2') {
        return Promise.resolve({
          id: 'user-other-2',
          email: 'other@powerguard.io',
          firstName: 'Other',
          lastName: 'Consumer',
          status: 'ACTIVE',
          roles: [{ name: 'CONSUMER' }],
        });
      }
      return Promise.resolve(null);
    }) as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('enforces consumer ownership on billing estimate and prediction routes (403 on cross-consumer IDOR)', async () => {
    jest.spyOn(prisma.consumerProfile, 'findFirst').mockResolvedValue({
      id: 'cons-profile-1',
      userId: 'user-owner-1',
      accountNumber: 'TN-10001',
      tariffCategory: 'LT-IA Domestic',
      cycleBudgetPaise: 200000,
      meters: [{ id: 'meter-1', serialNumber: 'PZEM-01', type: 'RESIDENTIAL', status: 'ACTIVE' }],
    } as any);

    const forbidden = await request(app)
      .get('/api/billing/consumer/cons-profile-1/estimate')
      .set('Authorization', `Bearer ${otherConsumerToken}`);

    expect(forbidden.status).toBe(403);
    expect(forbidden.body.success).toBe(false);
  });

  it('calculates TNPDCL tariff deterministically via POST /api/billing/calculate', async () => {
    jest.spyOn(prisma.tariffVersion, 'findFirst').mockResolvedValue(null as any);
    jest.spyOn(prisma.tariffVersion, 'count').mockRejectedValue(new Error('DB offline'));

    const res = await request(app)
      .post('/api/billing/calculate')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ totalUnitsKwh: 501 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalPaise).toBe(204840);
    expect(res.body.data.totalInr).toBe(2048.4);
    expect(res.body.data.eligibilityBranch).toBe('HIGH_ABOVE_500');
  });

  it('returns integrated e-Bill prediction using AI units + deterministic tariff engine', async () => {
    jest.spyOn(prisma.consumerProfile, 'findFirst').mockResolvedValue({
      id: 'cons-profile-1',
      userId: 'user-owner-1',
      accountNumber: 'TN-10001',
      tariffCategory: 'LT-IA Domestic',
      cycleBudgetPaise: 180000,
      meters: [{ id: 'meter-1', serialNumber: 'PZEM-01', type: 'RESIDENTIAL', status: 'ACTIVE' }],
    } as any);
    jest.spyOn(prisma.consumerProfile, 'findUnique').mockResolvedValue({
      userId: 'user-owner-1',
      meters: [{ id: 'meter-1' }],
    } as any);
    jest.spyOn(prisma.tariffVersion, 'findFirst').mockResolvedValue(null as any);
    jest.spyOn(prisma.tariffVersion, 'count').mockRejectedValue(new Error('offline fallback'));
    jest.spyOn(prisma.meterReading, 'findMany').mockResolvedValue([
      {
        id: 'r1',
        meterId: 'meter-1',
        value: 0,
        cumulativeKwh: 1000,
        timestamp: new Date(),
        source: 'SMART_METER',
        provenance: 'LIVE',
      },
      {
        id: 'r2',
        meterId: 'meter-1',
        value: 320,
        cumulativeKwh: 1320,
        timestamp: new Date(),
        source: 'SMART_METER',
        provenance: 'LIVE',
      },
    ] as any);
    jest.spyOn(prisma.meterLifecycleEvent, 'findMany').mockResolvedValue([]);
    jest.spyOn(prisma.bill, 'findFirst').mockResolvedValue({
      id: 'prev-bill-1',
      billingPeriod: new Date('2026-05-01T00:00:00Z'),
      totalUsageKwh: 410,
      totalAmount: 1003,
      totalPaise: 100300,
      reconciledActualPaise: null,
    } as any);
    jest.spyOn(prisma.alert, 'findMany').mockResolvedValue([]);
    jest.spyOn(prisma.alert, 'create').mockResolvedValue({ id: 'alert-mock-1' } as any);
    jest.spyOn(prisma.billPrediction, 'create').mockResolvedValue({} as any);

    jest.spyOn(aiService, 'predictCycleConsumption').mockResolvedValue({
      consumer_id: 'cons-profile-1',
      actual_consumed_kwh: 320,
      daily_average_kwh: 10.67,
      projected_daily_kwh: 10.5,
      predicted_remaining_kwh: 230,
      predicted_total_kwh: 550,
      remaining_days: 22,
      threshold_units: 500,
      likely_to_exceed_threshold: true,
      units_to_threshold: 180,
      model_used: 'TrendWeightedBiMonthlyForecaster-v1.0',
      uncertainty_range_kwh: null,
      evaluation_metrics: { uncertainty_range_supported: false },
    });

    const res = await request(app)
      .get('/api/billing/consumer/cons-profile-1/predict')
      .set('Authorization', `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const data = res.body.data;
    expect(data.telemetry.consumedKwh).toBe(320);
    expect(data.currentEstimate.totalPaise).toBe(56400); // 320 units -> 200 free + 120 * 4.70 = ₹564
    expect(data.prediction.predictedTotalKwh).toBe(550);
    // 550 units in HIGH_ABOVE_500: 100*0 + 300*4.70 (1410) + 100*6.30 (630) + 50*8.40 (420) = ₹2460.00
    expect(data.prediction.predictedBill.totalPaise).toBe(246000);
    expect(data.alerts.some((a: any) => a.type === 'THRESHOLD_EXCEEDED')).toBe(true);
    expect(data.alerts.some((a: any) => a.type === 'BUDGET_EXCEEDED')).toBe(true);
  });

  it('restricts tariff version creation and approval to ADMIN role only', async () => {
    const consumerAttempt = await request(app)
      .post('/api/billing/tariffs/versions')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ name: 'Unauthorized Change' });

    expect(consumerAttempt.status).toBe(403);

    const badAdminPayload = await request(app)
      .post('/api/billing/tariffs/versions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bad', effectiveFrom: '2026-01-01', slabs: [] });

    expect(badAdminPayload.status).toBe(400);
  });

  it('restricts CONSUMER lifecycle events to DEVICE_RESTART without custom baseline overrides', async () => {
    jest.spyOn(prisma.meter, 'findUnique').mockResolvedValue({
      id: 'meter-1',
      consumerId: 'cons-profile-1',
      consumer: { id: 'cons-profile-1', userId: 'user-owner-1' },
    } as any);
    const createSpy = jest.spyOn(prisma.meterLifecycleEvent, 'create').mockResolvedValue({
      id: 'ev-1',
      meterId: 'meter-1',
      eventType: 'DEVICE_RESTART',
      newBaselineKwh: 0,
    } as any);

    const forbiddenReplacement = await request(app)
      .post('/api/billing/meters/meter-1/lifecycle')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ eventType: 'METER_REPLACEMENT', newBaselineKwh: 500 });
    expect(forbiddenReplacement.status).toBe(403);

    const forbiddenOverride = await request(app)
      .post('/api/billing/meters/meter-1/lifecycle')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ eventType: 'DEVICE_RESTART', newBaselineKwh: 100 });
    expect(forbiddenOverride.status).toBe(403);

    const allowedRestart = await request(app)
      .post('/api/billing/meters/meter-1/lifecycle')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ eventType: 'DEVICE_RESTART', notes: 'ESP32 reboot' });
    expect(allowedRestart.status).toBe(201);
    expect(createSpy).toHaveBeenCalledTimes(1);

    const adminReplacement = await request(app)
      .post('/api/billing/meters/meter-1/lifecycle')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ eventType: 'METER_REPLACEMENT', previousReadingKwh: 700, newBaselineKwh: 10 });
    expect(adminReplacement.status).toBe(201);
    expect(createSpy).toHaveBeenCalledTimes(2);
  });

  it('triggers ANOMALY_DETECTED billing alert when cycle readings include isAnomaly=true', async () => {
    jest.spyOn(prisma.consumerProfile, 'findFirst').mockResolvedValue({
      id: 'cons-profile-1',
      userId: 'user-owner-1',
      accountNumber: 'TN-10001',
      tariffCategory: 'LT-IA Domestic',
      cycleBudgetPaise: 500000,
      meters: [{ id: 'meter-1', serialNumber: 'PZEM-01', type: 'RESIDENTIAL', status: 'ACTIVE' }],
    } as any);
    jest.spyOn(prisma.tariffVersion, 'findFirst').mockResolvedValue(null as any);
    jest.spyOn(prisma.tariffVersion, 'count').mockRejectedValue(new Error('offline fallback'));
    jest.spyOn(prisma.meterReading, 'findMany').mockResolvedValue([
      {
        id: 'r1',
        meterId: 'meter-1',
        value: 0,
        cumulativeKwh: 100,
        timestamp: new Date(),
        source: 'SMART_METER',
        provenance: 'LIVE',
        isAnomaly: false,
      },
      {
        id: 'r2',
        meterId: 'meter-1',
        value: 50,
        cumulativeKwh: 150,
        timestamp: new Date(),
        source: 'SMART_METER',
        provenance: 'LIVE',
        isAnomaly: true,
      },
    ] as any);
    jest.spyOn(prisma.meterLifecycleEvent, 'findMany').mockResolvedValue([]);
    jest.spyOn(prisma.bill, 'findFirst').mockResolvedValue(null);
    jest.spyOn(prisma.alert, 'findMany').mockResolvedValue([]);
    jest.spyOn(prisma.alert, 'create').mockResolvedValue({ id: 'alert-anom-1' } as any);
    jest.spyOn(prisma.billPrediction, 'create').mockResolvedValue({} as any);
    jest.spyOn(aiService, 'predictCycleConsumption').mockResolvedValue(null);

    const res = await request(app)
      .get('/api/billing/consumer/cons-profile-1/predict')
      .set('Authorization', `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.telemetry.quality.anomalyCount).toBe(1);
    expect(res.body.data.alerts.some((a: any) => a.type === 'ANOMALY_DETECTED')).toBe(true);
  });

  it('returns 400 for invalid limit, invalid cycleStart/cycleEnd, invalid unitRoundingMode, and out-of-range generate month', async () => {
    const badLimit = await request(app)
      .get('/api/billing/predictions/cons-profile-1?limit=abc')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(badLimit.status).toBe(400);

    const overLimit = await request(app)
      .get('/api/billing/predictions/cons-profile-1?limit=101')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(overLimit.status).toBe(400);

    const badDate = await request(app)
      .get('/api/billing/consumer/cons-profile-1/estimate?cycleStart=not-a-date')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(badDate.status).toBe(400);

    const badRounding = await request(app)
      .get('/api/billing/consumer/cons-profile-1/predict?unitRoundingMode=BOGUS')
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(badRounding.status).toBe(400);

    const badMonth = await request(app)
      .post('/api/billing/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ month: 13, year: 2026 });
    expect(badMonth.status).toBe(400);
  });

  it('updates existing cycle bill on reconcileBill instead of inserting duplicate cycle rows', async () => {
    jest.spyOn(prisma.consumerProfile, 'findFirst').mockResolvedValue({
      id: 'cons-profile-1',
      userId: 'user-owner-1',
      accountNumber: 'TN-10001',
      tariffCategory: 'LT-IA Domestic',
      cycleBudgetPaise: 250000,
      meters: [{ id: 'meter-1', serialNumber: 'PZEM-01', type: 'RESIDENTIAL', status: 'ACTIVE' }],
    } as any);
    jest.spyOn(prisma.tariffVersion, 'findFirst').mockResolvedValue(null as any);
    jest.spyOn(prisma.tariffVersion, 'count').mockRejectedValue(new Error('offline fallback'));
    jest.spyOn(prisma.meterReading, 'findMany').mockResolvedValue([
      {
        id: 'r1',
        meterId: 'meter-1',
        value: 0,
        cumulativeKwh: 100,
        timestamp: new Date(),
        source: 'SMART_METER',
        provenance: 'LIVE',
      },
      {
        id: 'r2',
        meterId: 'meter-1',
        value: 0,
        cumulativeKwh: 500,
        timestamp: new Date(),
        source: 'SMART_METER',
        provenance: 'LIVE',
      },
    ] as any);
    jest.spyOn(prisma.meterLifecycleEvent, 'findMany').mockResolvedValue([]);
    jest.spyOn(prisma.bill, 'findFirst')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'existing-bill-1',
        consumerId: 'cons-profile-1',
        totalUsageKwh: 400,
        totalPaise: 94000,
      } as any);
    const updateSpy = jest.spyOn(prisma.bill, 'update').mockResolvedValue({
      id: 'existing-bill-1',
      reconciledActualPaise: 96000,
      status: 'PAID',
    } as any);
    const createSpy = jest.spyOn(prisma.bill, 'create');

    const res = await request(app)
      .post('/api/billing/reconcile')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({
        consumerId: 'cons-profile-1',
        actualAmountInr: 960,
        notes: 'Official TNPDCL receipt',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.bill.id).toBe('existing-bill-1');
    expect(res.body.data.varianceInr).toBe(20);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'existing-bill-1' },
        data: expect.objectContaining({
          budgetLimitPaise: 250000,
          reconciledActualPaise: 96000,
          status: 'PAID',
        }),
      })
    );
    expect(createSpy).not.toHaveBeenCalled();
  });
});
