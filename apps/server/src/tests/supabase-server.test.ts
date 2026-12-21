import request from 'supertest';
import app from '../app';
import * as supabaseServer from '../lib/supabaseServer';
import { DEFAULT_TNPDCL_LT_IA_2026_CONFIG, TariffVersionConfig } from '../modules/billing/tariff.engine';
import { tariffVersionService } from '../modules/billing/tariff.service';
import { aiService } from '../services/ai.service';

describe('Backend @supabase/server Configuration & Express Integration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SUPABASE_URL: 'https://egvgaohplvjrldfkhlkq.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_OPT9e_7QFHxjYhk9BR8J6g_faAYjlkU',
      SUPABASE_JWKS_URL: 'https://egvgaohplvjrldfkhlkq.supabase.co/auth/v1/.well-known/jwks.json',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it('resolves Supabase URL, publishable key, and JWKS URL cleanly via @supabase/server/core', () => {
    const env = supabaseServer.getSupabaseServerEnv();
    expect(env.url).toBe('https://egvgaohplvjrldfkhlkq.supabase.co');
    expect(env.publishableKeys?.default).toBe('sb_publishable_OPT9e_7QFHxjYhk9BR8J6g_faAYjlkU');

    const userClient = supabaseServer.getSupabaseUserClient('dummy-jwt-token');
    expect(userClient).toBeDefined();
  });

  it('rejects unauthenticated requests to /api/integration/supabase/me with 401', async () => {
    const res = await request(app).get('/api/integration/supabase/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('calculates TNPDCL tariff for a verified Supabase JWT on POST /api/integration/supabase/calculate-tariff', async () => {
    jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
      userClaims: { id: 'sb-user-123', email: 'iot@powerguard.io', role: 'authenticated' } as any,
      jwtClaims: { sub: 'sb-user-123' } as any,
      error: null,
    });

    const res = await request(app)
      .post('/api/integration/supabase/calculate-tariff')
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({ totalUnitsKwh: 501 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.supabaseUserId).toBe('sb-user-123');
    expect(res.body.data.calculation.totalPaise).toBe(204840);
  });

  it('uses active DB tariff version when available and falls back safely when DB is unavailable', async () => {
    jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
      userClaims: { id: 'sb-user-123', email: 'iot@powerguard.io', role: 'authenticated' } as any,
      jwtClaims: { sub: 'sb-user-123' } as any,
      error: null,
    });

    const customActiveConfig: TariffVersionConfig = {
      ...DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
      id: 'active-v2',
      code: 'TNPDCL-LT-IA-2026-V2',
      versionNumber: 2,
      fixedChargePaise: 2500,
    };

    const activeSpy = jest
      .spyOn(tariffVersionService, 'getActiveTariffConfig')
      .mockResolvedValueOnce(customActiveConfig)
      .mockRejectedValueOnce(new Error('MySQL offline'));

    const withActive = await request(app)
      .post('/api/integration/supabase/calculate-tariff')
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({ totalUnitsKwh: 500 });

    expect(withActive.status).toBe(200);
    expect(withActive.body.data.calculation.tariffVersion.code).toBe('TNPDCL-LT-IA-2026-V2');
    expect(withActive.body.data.calculation.totalPaise).toBe(159500);

    const withFallback = await request(app)
      .post('/api/integration/supabase/calculate-tariff')
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({ totalUnitsKwh: 500 });

    expect(withFallback.status).toBe(200);
    expect(withFallback.body.data.calculation.tariffVersion.code).toBe(DEFAULT_TNPDCL_LT_IA_2026_CONFIG.code);
    expect(withFallback.body.data.calculation.totalPaise).toBe(157000);
    expect(activeSpy).toHaveBeenCalledTimes(2);
  });

  it.each([
    [-1],
    [1_000_001],
    ['abc'],
    [''],
    [null],
    [true],
  ])(
    'rejects out-of-bounds or invalid totalUnitsKwh (%p) on POST /api/integration/supabase/calculate-tariff with 400',
    async (badUnits) => {
      jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
        userClaims: { id: 'sb-user-123', email: 'iot@powerguard.io', role: 'authenticated' } as any,
        jwtClaims: { sub: 'sb-user-123' } as any,
        error: null,
      });

      const res = await request(app)
        .post('/api/integration/supabase/calculate-tariff')
        .set('Authorization', 'Bearer mock-valid-sb-jwt')
        .send({ totalUnitsKwh: badUnits });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    }
  );

  it('creates a user-scoped Supabase client via createUserScopedSupabaseClient without SUPABASE_SECRET_KEY', () => {
    const client = supabaseServer.createUserScopedSupabaseClient('Bearer test-user-jwt');
    expect(client).toBeDefined();
  });

  it('predicts cycle bill via Supabase RLS client on POST /api/integration/supabase/devices/:deviceId/predict-cycle', async () => {
    const deviceId = '11111111-1111-4111-8111-111111111111';
    jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
      userClaims: { id: 'sb-user-123', email: 'iot@powerguard.io', role: 'authenticated' } as any,
      jwtClaims: { sub: 'sb-user-123' } as any,
      error: null,
    });

    const insertSingle = jest.fn().mockResolvedValue({
      data: { id: 'pred-sb-1', device_id: deviceId, predicted_paise: 246000 },
      error: null,
    });

    const mockSupabaseClient: any = {
      from: jest.fn((table: string) => {
        if (table === 'devices') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: deviceId,
                    user_id: 'sb-user-123',
                    name: 'Main PZEM Meter',
                    location: 'Chennai',
                    max_wattage: 5000,
                    is_online: true,
                    last_seen_at: '2026-07-10T10:00:00Z',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'power_logs') {
          return {
            select: () => ({
              eq: () => ({
                gte: () => ({
                  lte: () => ({
                    order: async () => ({
                      data: [
                        {
                          id: 1,
                          device_id: deviceId,
                          cumulative_kwh: 1000,
                          provenance: 'LIVE',
                          is_duplicate: false,
                          recorded_at: new Date().toISOString(),
                        },
                        {
                          id: 2,
                          device_id: deviceId,
                          cumulative_kwh: 1320,
                          provenance: 'LIVE',
                          is_duplicate: false,
                          recorded_at: new Date().toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'meter_lifecycle_events') {
          return {
            select: () => ({
              eq: () => ({
                gte: () => ({
                  lte: () => ({
                    order: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'tariff_versions') {
          return {
            select: () => ({
              eq: () => ({
                lte: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'bills') {
          return {
            select: () => ({
              eq: () => ({
                lt: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'bill_predictions') {
          return {
            insert: () => ({
              select: () => ({
                single: insertSingle,
              }),
            }),
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [{ id: 'pred-sb-1', device_id: deviceId, predicted_paise: 246000 }],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    };

    jest.spyOn(supabaseServer, 'createUserScopedSupabaseClient').mockReturnValue(mockSupabaseClient);
    jest.spyOn(aiService, 'predictCycleConsumption').mockResolvedValue({
      consumer_id: deviceId,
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

    const badUuid = await request(app)
      .post('/api/integration/supabase/devices/not-a-uuid/predict-cycle')
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({});
    expect(badUuid.status).toBe(400);

    const ok = await request(app)
      .post(`/api/integration/supabase/devices/${deviceId}/predict-cycle`)
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({});
    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.telemetry.consumedKwh).toBe(320);
    expect(ok.body.data.prediction.predictedBill.totalPaise).toBe(246000);
    expect(ok.body.data.storedPrediction.id).toBe('pred-sb-1');

    const historyOk = await request(app)
      .get(`/api/integration/supabase/devices/${deviceId}/predictions?limit=10`)
      .set('Authorization', 'Bearer mock-valid-sb-jwt');
    expect(historyOk.status).toBe(200);
    expect(historyOk.body.data).toHaveLength(1);

    const historyBadLimit = await request(app)
      .get(`/api/integration/supabase/devices/${deviceId}/predictions?limit=abc`)
      .set('Authorization', 'Bearer mock-valid-sb-jwt');
    expect(historyBadLimit.status).toBe(400);
  });

  it('returns 404 for unknown device and 503 for unmigrated Supabase tables on predict-cycle', async () => {
    const deviceId = '22222222-2222-4222-8222-222222222222';
    jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
      userClaims: { id: 'sb-user-123', email: 'iot@powerguard.io', role: 'authenticated' } as any,
      jwtClaims: { sub: 'sb-user-123' } as any,
      error: null,
    });

    jest.spyOn(supabaseServer, 'createUserScopedSupabaseClient').mockReturnValueOnce({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    } as any);

    const notFound = await request(app)
      .post(`/api/integration/supabase/devices/${deviceId}/predict-cycle`)
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({});
    expect(notFound.status).toBe(404);

    jest.spyOn(supabaseServer, 'createUserScopedSupabaseClient').mockReturnValueOnce({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: null,
              error: { code: 'PGRST205', message: "Could not find the table 'public.devices' in the schema cache" },
            }),
          }),
        }),
      }),
    } as any);

    const unmigrated = await request(app)
      .post(`/api/integration/supabase/devices/${deviceId}/predict-cycle`)
      .set('Authorization', `Bearer mock-valid-sb-jwt`)
      .send({});
    expect(unmigrated.status).toBe(503);
    expect(unmigrated.body.code).toBe('SUPABASE_SCHEMA_UNAVAILABLE');
  });

  it('enforces app_metadata.role ADMIN/SUPER_ADMIN on Supabase tariff draft and approval routes', async () => {
    const tariffId = '33333333-3333-4333-8333-333333333333';
    const validSlabs = [
      { branch: 'LOW_UPTO_500', fromUnit: 0, toUnit: 200, ratePaise: 0, isFreeSlab: true, sortOrder: 1 },
      { branch: 'LOW_UPTO_500', fromUnit: 201, toUnit: 500, ratePaise: 470, isFreeSlab: false, sortOrder: 2 },
      { branch: 'HIGH_ABOVE_500', fromUnit: 0, toUnit: 100, ratePaise: 0, isFreeSlab: true, sortOrder: 1 },
      { branch: 'HIGH_ABOVE_500', fromUnit: 101, toUnit: null, ratePaise: 630, isFreeSlab: false, sortOrder: 2 },
    ];

    // Consumer with spoofed user_metadata.role = ADMIN must still get 403
    jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
      userClaims: {
        id: 'sb-user-123',
        email: 'consumer@powerguard.io',
        role: 'authenticated',
        appMetadata: { role: 'CONSUMER' },
        userMetadata: { role: 'ADMIN' },
      } as any,
      jwtClaims: { sub: 'sb-user-123', app_metadata: { role: 'CONSUMER' } } as any,
      error: null,
    });
    jest.spyOn(supabaseServer, 'createUserScopedSupabaseClient').mockReturnValue({
      from: (table: string) => ({
        select: () => ({
          order: () => ({
            order: async () => ({ data: table === 'tariff_versions' ? [] : [], error: null }),
          }),
        }),
      }),
    } as any);

    const consumerDraft = await request(app)
      .post('/api/integration/supabase/tariffs/draft')
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({ code: 'TNPDCL-TEST-V2', slabs: validSlabs });
    expect(consumerDraft.status).toBe(403);

    const consumerApprove = await request(app)
      .post(`/api/integration/supabase/tariffs/${tariffId}/approve`)
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({ regulatoryOrderRef: 'TNERC-2026-99' });
    expect(consumerApprove.status).toBe(403);

    const consumerList = await request(app)
      .get('/api/integration/supabase/tariffs')
      .set('Authorization', 'Bearer mock-valid-sb-jwt');
    expect(consumerList.status).toBe(200);
    expect(consumerList.body.data.isAdmin).toBe(false);
    expect(consumerList.body.data.auditLogs).toEqual([]);

    // Now test ADMIN from app_metadata
    jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
      userClaims: {
        id: 'sb-admin-1',
        email: 'admin@powerguard.io',
        role: 'authenticated',
        appMetadata: { role: 'ADMIN' },
      } as any,
      jwtClaims: { sub: 'sb-admin-1', app_metadata: { role: 'ADMIN' } } as any,
      error: null,
    });

    const auditInserts: any[] = [];
    jest.spyOn(supabaseServer, 'createUserScopedSupabaseClient').mockReturnValue({
      from: (table: string) => {
        if (table === 'tariff_versions') {
          return {
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: {
                    id: tariffId,
                    code: 'TNPDCL-TEST-V2',
                    category: 'LT-IA',
                    status: 'DRAFT',
                    verification_status: 'VERIFIED',
                    regulatory_order_ref: 'TNERC-2026-99',
                  },
                  error: null,
                }),
              }),
            }),
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: tariffId,
                    code: 'TNPDCL-TEST-V2',
                    category: 'LT-IA',
                    status: 'DRAFT',
                    verification_status: 'VERIFIED',
                    regulatory_order_ref: 'TNERC-2026-99',
                    fixed_charge_paise: 0,
                    tariff_slabs: validSlabs.map((s) => ({
                      bracket_type: s.branch,
                      slab_order: s.sortOrder,
                      from_unit: s.fromUnit,
                      to_unit: s.toUnit,
                      rate_paise: s.ratePaise,
                      is_free_slab: s.isFreeSlab,
                    })),
                  },
                  error: null,
                }),
              }),
              neq: () => ({
                eq: () => ({
                  eq: async () => ({ data: [], error: null }),
                }),
              }),
            }),
            update: () => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: tariffId,
                      code: 'TNPDCL-TEST-V2',
                      status: 'APPROVED',
                      verification_status: 'VERIFIED',
                      regulatory_order_ref: 'TNERC-2026-99',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'tariff_slabs') {
          return {
            insert: () => ({
              select: async () => ({ data: validSlabs, error: null }),
            }),
          };
        }
        if (table === 'tariff_audit_logs') {
          return {
            insert: async (payload: any) => {
              auditInserts.push(payload);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as any);

    const adminDraft = await request(app)
      .post('/api/integration/supabase/tariffs/draft')
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({
        code: 'TNPDCL-TEST-V2',
        regulatoryOrderRef: 'TNERC-2026-99',
        verificationStatus: 'VERIFIED',
        slabs: validSlabs,
      });
    expect(adminDraft.status).toBe(201);
    expect(adminDraft.body.data.verification_status).toBe('VERIFIED');

    const adminApprove = await request(app)
      .post(`/api/integration/supabase/tariffs/${tariffId}/approve`)
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({});
    expect(adminApprove.status).toBe(200);
    expect(adminApprove.body.data.status).toBe('APPROVED');
    expect(adminApprove.body.data.verification_status).toBe('VERIFIED');
    expect(auditInserts).toHaveLength(2);
  });

  it('reconciles official utility bills to public.bills via POST /api/integration/supabase/bills/reconcile', async () => {
    const deviceId = '11111111-1111-4111-8111-111111111111';
    jest.spyOn(supabaseServer, 'verifySupabaseBearerToken').mockResolvedValue({
      userClaims: { id: 'sb-user-123', email: 'iot@powerguard.io', role: 'authenticated' } as any,
      jwtClaims: { sub: 'sb-user-123' } as any,
      error: null,
    });

    const upsertSpy = jest.fn().mockReturnValue({
      select: () => ({
        single: async () => ({
          data: {
            id: 'bill-sb-1',
            device_id: deviceId,
            actual_units_kwh: 500,
            computed_paise: 157000,
            official_bill_paise: 160000,
            variance_paise: 3000,
            tariff_verification_status: 'PENDING_REGULATORY_VERIFICATION',
            status: 'RECONCILED',
          },
          error: null,
        }),
      }),
    });

    jest.spyOn(supabaseServer, 'createUserScopedSupabaseClient').mockReturnValue({
      from: (table: string) => {
        if (table === 'devices') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: deviceId, user_id: 'sb-user-123', name: 'Main Meter' },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'tariff_versions') {
          return {
            select: () => ({
              eq: () => ({
                lte: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'bills') {
          return { upsert: upsertSpy };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as any);

    const ok = await request(app)
      .post('/api/integration/supabase/bills/reconcile')
      .set('Authorization', 'Bearer mock-valid-sb-jwt')
      .send({
        deviceId,
        units: 500,
        officialBillAmountInr: 1600,
      });

    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.estimatedInr).toBe(1570);
    expect(ok.body.data.officialInr).toBe(1600);
    expect(ok.body.data.varianceInr).toBe(30);
    expect(ok.body.data.tariffVerificationStatus).toBe('PENDING_REGULATORY_VERIFICATION');
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        device_id: deviceId,
        computed_paise: 157000,
        official_bill_paise: 160000,
        variance_paise: 3000,
        status: 'RECONCILED',
      }),
      { onConflict: 'device_id,cycle_start,cycle_end' }
    );
  });
});
