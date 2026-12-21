import { Response, NextFunction } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { AuthRequest } from '../../middleware/authenticate';
import { integrationService } from './integration.service';
import logger from '../../config/logger';
import {
  createUserScopedSupabaseClient,
  verifySupabaseBearerToken,
} from '../../lib/supabaseServer';
import {
  DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
  TariffEligibilityBranch,
  TariffVersionConfig,
  UnitRoundingMode,
  calculateTnDomesticTariff,
  inrToPaise,
  paiseToInr,
  validateTariffConfig,
} from '../billing/tariff.engine';
import { tariffVersionService } from '../billing/tariff.service';
import {
  MeterLifecycleEventInput,
  RawMeterReadingInput,
  aggregateCycleConsumption,
  resolveBiMonthlyCycle,
} from '../billing/meterCycle.aggregator';
import { evaluateBillingAlerts } from '../billing/billing.alerts';
import { aiService } from '../../services/ai.service';

export interface SupabaseAuthContext {
  userId: string;
  userClaims: {
    id: string;
    email?: string;
    role?: string;
    appMetadata?: Record<string, unknown>;
    userMetadata?: Record<string, unknown>;
  };
  jwtClaims: Record<string, unknown> | null;
  token: string;
  client: SupabaseClient;
}

export interface SupabaseAuthRequest extends AuthRequest {
  supabaseAuth?: SupabaseAuthContext;
}

const uuidSchema = z.string().uuid('Invalid deviceId UUID');

const supabasePredictCycleSchema = z
  .object({
    cycleStart: z
      .string()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid cycleStart date')
      .optional(),
    cycleEnd: z
      .string()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid cycleEnd date')
      .optional(),
    allowSimulated: z.boolean().optional(),
    allowCached: z.boolean().optional(),
    unitRoundingMode: z
      .enum(['EXACT_DECIMAL', 'FLOOR_UNIT', 'CEIL_UNIT', 'NEAREST_UNIT'])
      .optional(),
  })
  .refine(
    (data) =>
      !data.cycleStart ||
      !data.cycleEnd ||
      new Date(data.cycleEnd).getTime() > new Date(data.cycleStart).getTime(),
    'cycleEnd must be after cycleStart'
  );

const predictionsLimitSchema = z.object({
  limit: z
    .string()
    .trim()
    .regex(/^\d+$/, 'limit must be an integer between 1 and 100')
    .transform((v) => Number(v))
    .refine((n) => Number.isInteger(n) && n >= 1 && n <= 100, 'limit must be an integer between 1 and 100')
    .optional(),
});

const supabaseSlabInputSchema = z.object({
  branch: z.enum(['LOW_UPTO_500', 'HIGH_ABOVE_500']),
  fromUnit: z.number().int().min(0),
  toUnit: z.number().int().min(1).nullable(),
  ratePaise: z.number().int().min(0),
  isFreeSlab: z.boolean().default(false),
  sortOrder: z.number().int().min(1),
});

const supabaseCreateDraftTariffSchema = z.object({
  code: z.string().min(3).max(64).optional(),
  category: z.string().min(2).max(64).optional(),
  consumerCategory: z.string().min(2).max(64).optional(),
  effectiveFrom: z
    .string()
    .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid effectiveFrom date')
    .optional(),
  fixedChargePaise: z.number().int().min(0).default(0),
  minChargePaise: z.number().int().min(0).default(0),
  regulatoryOrderRef: z.string().max(191).nullable().optional(),
  verificationStatus: z
    .enum(['PENDING_REGULATORY_VERIFICATION', 'VERIFIED'])
    .optional(),
  notes: z.string().max(1000).optional(),
  slabs: z.array(supabaseSlabInputSchema).min(2),
});

const supabaseApproveTariffSchema = z.object({
  regulatoryOrderRef: z.string().max(191).nullable().optional(),
  verificationStatus: z
    .enum(['PENDING_REGULATORY_VERIFICATION', 'VERIFIED'])
    .optional(),
  notes: z.string().max(1000).optional(),
});

const supabaseReconcileBillSchema = z
  .object({
    deviceId: z.string().uuid('Invalid deviceId UUID'),
    cycleStart: z
      .string()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid cycleStart date')
      .optional(),
    cycleEnd: z
      .string()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid cycleEnd date')
      .optional(),
    officialBillAmountInr: z.number().finite().min(0).max(10_000_000).optional(),
    actualAmountInr: z.number().finite().min(0).max(10_000_000).optional(),
    actualUnitsKwh: z.number().finite().min(0).max(1_000_000).optional(),
    units: z.number().finite().min(0).max(1_000_000).optional(),
    notes: z.string().max(1000).optional(),
  })
  .refine(
    (d) => d.officialBillAmountInr !== undefined || d.actualAmountInr !== undefined,
    'officialBillAmountInr or actualAmountInr is required'
  )
  .refine(
    (d) =>
      !d.cycleStart ||
      !d.cycleEnd ||
      new Date(d.cycleEnd).getTime() > new Date(d.cycleStart).getTime(),
    'cycleEnd must be after cycleStart'
  );

function getSupabaseAppRole(auth: SupabaseAuthContext): string {
  const fromUserClaims = auth.userClaims.appMetadata?.role;
  const fromJwtClaims = (auth.jwtClaims?.app_metadata as Record<string, unknown> | undefined)?.role;
  const rawRole = typeof fromUserClaims === 'string'
    ? fromUserClaims
    : typeof fromJwtClaims === 'string'
      ? fromJwtClaims
      : 'CONSUMER';
  return rawRole.trim().toUpperCase() || 'CONSUMER';
}

function isSupabaseAdmin(auth: SupabaseAuthContext): boolean {
  const role = getSupabaseAppRole(auth);
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

function isSupabaseMissingTableError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

function sendSupabaseDbError(res: Response, context: string, error: any): void {
  if (isSupabaseMissingTableError(error)) {
    res.status(503).json({
      success: false,
      code: 'SUPABASE_SCHEMA_UNAVAILABLE',
      error: `Supabase table unavailable for ${context}; ensure Supabase migrations have been applied.`,
    });
    return;
  }
  const code = String(error?.code || '');
  if (code === '42501') {
    res.status(403).json({
      success: false,
      code: 'SUPABASE_RLS_FORBIDDEN',
      error: `Permission denied by Supabase RLS during ${context}.`,
    });
    return;
  }
  if (code === '23505') {
    res.status(409).json({
      success: false,
      code: 'SUPABASE_CONFLICT',
      error: `Duplicate record conflict during ${context}.`,
    });
    return;
  }
  res.status(502).json({
    success: false,
    code: 'SUPABASE_UPSTREAM_ERROR',
    error: `Supabase query failed during ${context}.`,
  });
}

function mapSupabaseTariffToConfig(row: any): TariffVersionConfig {
  if (!row || !Array.isArray(row.tariff_slabs) || row.tariff_slabs.length === 0) {
    return DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
  }

  const mapped: TariffVersionConfig = {
    id: String(row.id),
    code: String(row.code || DEFAULT_TNPDCL_LT_IA_2026_CONFIG.code),
    name: String(row.code || DEFAULT_TNPDCL_LT_IA_2026_CONFIG.name),
    state: 'Tamil Nadu',
    discom: 'TNPDCL',
    consumerCategory:
      row.category === 'LT-IA' ? 'LT-IA Domestic' : String(row.category || 'LT-IA Domestic'),
    billingFrequency: 'BI_MONTHLY',
    currency: 'INR',
    versionNumber: 1,
    status: String(row.status || 'APPROVED'),
    verificationStatus:
      row.verification_status === 'VERIFIED' ? 'VERIFIED' : 'PENDING_REGULATORY_VERIFICATION',
    regulatoryOrderRef: row.regulatory_order_ref ?? null,
    notes: null,
    effectiveFrom: row.effective_from || DEFAULT_TNPDCL_LT_IA_2026_CONFIG.effectiveFrom,
    effectiveTo: null,
    fixedChargePaise: Number(row.fixed_charge_paise ?? 0),
    taxRateBps: 0,
    lowBranchMaxUnits: 500,
    lowBranchFreeUnits: 200,
    highBranchFreeUnits: 100,
    slabs: row.tariff_slabs.map((s: any) => ({
      branch: s.bracket_type as TariffEligibilityBranch,
      fromUnit: Number(s.from_unit),
      toUnit: s.to_unit !== null && s.to_unit !== undefined ? Number(s.to_unit) : null,
      ratePaise: Number(s.rate_paise),
      isFreeSlab: Boolean(s.is_free_slab),
      sortOrder: Number(s.slab_order),
    })),
  };

  return validateTariffConfig(mapped).length === 0 ? mapped : DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
}

export const verifySupabaseAuth = async (
  req: SupabaseAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearer) {
      res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
      return;
    }

    let verified;
    try {
      verified = await verifySupabaseBearerToken(bearer);
    } catch (err: any) {
      logger.warn(`Supabase auth verification unavailable: ${err?.message || err}`);
      res.status(503).json({
        success: false,
        error: 'Supabase authentication configuration unavailable',
      });
      return;
    }

    if (verified.error || !verified.userClaims) {
      res.status(401).json({ success: false, error: 'Invalid or expired Supabase JWT' });
      return;
    }

    const client = createUserScopedSupabaseClient(bearer);
    req.supabaseAuth = {
      userId: verified.userClaims.id,
      userClaims: verified.userClaims,
      jwtClaims: verified.jwtClaims,
      token: bearer,
      client,
    };
    next();
  } catch (error) {
    next(error);
  }
};

export class IntegrationController {
  
  public uploadMeters = async (req: AuthRequest, res: Response, _next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ success: false, error: 'No file uploaded' });
        return;
      }
      
      const tenantId = req.tenantId || req.user?.organizationId;
      if (!tenantId) {
        res.status(403).json({ success: false, error: 'Missing tenant context' });
        return;
      }

      const result = await integrationService.importMeters(req.file.path, tenantId, req.file.mimetype);
      res.json({ success: true, data: result });
    } catch (error) {
      logger.error('File upload error', error);
      res.status(500).json({ success: false, error: 'Failed to process file' });
    }
  };

  public exportAlertsCsv = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const tenantId = req.tenantId || req.user?.organizationId;
      if (!tenantId) {
        res.status(403).json({ success: false, error: 'Missing tenant context' });
        return;
      }

      const csvData = await integrationService.exportAlerts(tenantId);
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="alerts_export.csv"');
      res.send(csvData);
    } catch (error) {
      next(error);
    }
  };

  public handleScadaTelemetry = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      // This endpoint expects API Key authentication (x-api-key)
      const scopes = req.apiScopes || [];
      if (!scopes.includes('scada:write')) {
        res.status(403).json({ success: false, error: 'Insufficient API Key scopes. Requires scada:write' });
        return;
      }

      // In a real implementation, this would rapidly ingest bulk telemetry arrays from SCADA RTUs
      const { data } = req.body ?? {};
      logger.info(`Received SCADA telemetry batch for tenant ${req.tenantId}. Items: ${data?.length || 0}`);
      
      res.status(202).json({ success: true, message: 'Telemetry accepted for processing' });
    } catch (error) {
      next(error);
    }
  };

  public verifySupabaseUser = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }

      res.json({
        success: true,
        data: {
          user: req.supabaseAuth.userClaims,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  public calculateSupabaseUserTariff = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }

      const rawUnits = req.body?.totalUnitsKwh;
      const totalUnitsKwh =
        typeof rawUnits === 'number'
          ? rawUnits
          : typeof rawUnits === 'string' && rawUnits.trim() !== ''
            ? Number(rawUnits)
            : Number.NaN;

      if (!Number.isFinite(totalUnitsKwh) || totalUnitsKwh < 0 || totalUnitsKwh > 1_000_000) {
        res.status(400).json({
          success: false,
          error: 'totalUnitsKwh must be a finite number between 0 and 1000000',
        });
        return;
      }

      // Align with approved DB tariff revisions when available, but fall back to the
      // baseline LT-IA 2026 schedule if MySQL is offline so Supabase clients are not blocked.
      let tariffConfig: TariffVersionConfig = DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
      try {
        tariffConfig = await tariffVersionService.getActiveTariffConfig();
      } catch {
        tariffConfig = DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
      }

      const result = calculateTnDomesticTariff({ totalUnitsKwh, tariffConfig });
      res.json({
        success: true,
        data: {
          supabaseUserId: req.supabaseAuth.userId,
          calculation: result,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  public predictSupabaseDeviceCycle = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }

      const parsedDeviceId = uuidSchema.safeParse(req.params.deviceId);
      if (!parsedDeviceId.success) {
        res.status(400).json({ success: false, error: 'Invalid deviceId UUID' });
        return;
      }

      const parsedBody = supabasePredictCycleSchema.safeParse(req.body ?? {});
      if (!parsedBody.success) {
        res.status(400).json({
          success: false,
          error: parsedBody.error.errors.map((e) => e.message).join('; '),
        });
        return;
      }

      const deviceId = parsedDeviceId.data;
      const supabase = req.supabaseAuth.client;
      const cycle = resolveBiMonthlyCycle(
        new Date(),
        parsedBody.data.cycleStart,
        parsedBody.data.cycleEnd
      );

      // 1. Fetch owned device under Supabase RLS (omitting device_token_hash)
      const { data: device, error: deviceErr } = await supabase
        .from('devices')
        .select('id, user_id, name, location, max_wattage, is_online, last_seen_at, created_at')
        .eq('id', deviceId)
        .maybeSingle();

      if (deviceErr) {
        sendSupabaseDbError(res, 'device lookup', deviceErr);
        return;
      }
      if (!device) {
        res.status(404).json({ success: false, error: 'Device not found' });
        return;
      }

      // 2. Fetch cycle power_logs, lifecycle events, active tariff_versions/slabs, and previous bill
      const [logsRes, eventsRes, tariffRes, prevBillRes] = await Promise.all([
        supabase
          .from('power_logs')
          .select('id, device_id, voltage, current_amps, power_watts, cumulative_kwh, provenance, is_duplicate, recorded_at')
          .eq('device_id', deviceId)
          .gte('recorded_at', cycle.cycleStart.toISOString())
          .lte('recorded_at', cycle.cycleEnd.toISOString())
          .order('recorded_at', { ascending: true }),
        supabase
          .from('meter_lifecycle_events')
          .select('id, device_id, event_type, previous_cumulative_kwh, new_baseline_kwh, effective_at, notes')
          .eq('device_id', deviceId)
          .gte('effective_at', cycle.cycleStart.toISOString())
          .lte('effective_at', cycle.cycleEnd.toISOString())
          .order('effective_at', { ascending: true }),
        supabase
          .from('tariff_versions')
          .select(
            'id, code, category, status, verification_status, regulatory_order_ref, effective_from, fixed_charge_paise, currency, tariff_slabs(bracket_type, slab_order, from_unit, to_unit, rate_paise, is_free_slab)'
          )
          .eq('status', 'APPROVED')
          .lte('effective_from', cycle.cycleStart.toISOString())
          .order('effective_from', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('bills')
          .select('id, cycle_start, actual_units_kwh, computed_paise, official_bill_paise')
          .eq('device_id', deviceId)
          .lt('cycle_start', cycle.cycleStart.toISOString())
          .order('cycle_start', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (logsRes.error) {
        sendSupabaseDbError(res, 'power_logs query', logsRes.error);
        return;
      }
      if (eventsRes.error) {
        sendSupabaseDbError(res, 'meter_lifecycle_events query', eventsRes.error);
        return;
      }
      if (tariffRes.error) {
        sendSupabaseDbError(res, 'tariff_versions query', tariffRes.error);
        return;
      }
      if (prevBillRes.error && isSupabaseMissingTableError(prevBillRes.error)) {
        sendSupabaseDbError(res, 'bills query', prevBillRes.error);
        return;
      }

      const readings: RawMeterReadingInput[] = (logsRes.data || []).map((row: any) => ({
        id: String(row.id),
        meterId: row.device_id,
        value:
          row.cumulative_kwh !== null && row.cumulative_kwh !== undefined
            ? Number(row.cumulative_kwh)
            : 0,
        cumulativeKwh:
          row.cumulative_kwh !== null && row.cumulative_kwh !== undefined
            ? Number(row.cumulative_kwh)
            : null,
        timestamp: row.recorded_at,
        provenance: row.provenance || 'LIVE',
        isDuplicate: Boolean(row.is_duplicate),
      }));

      const lifecycleEvents: MeterLifecycleEventInput[] = (eventsRes.data || []).map((ev: any) => ({
        id: ev.id,
        meterId: ev.device_id,
        eventType: ev.event_type,
        previousReadingKwh:
          ev.previous_cumulative_kwh !== null && ev.previous_cumulative_kwh !== undefined
            ? Number(ev.previous_cumulative_kwh)
            : null,
        newBaselineKwh:
          ev.new_baseline_kwh !== null && ev.new_baseline_kwh !== undefined
            ? Number(ev.new_baseline_kwh)
            : 0,
        effectiveAt: ev.effective_at,
        notes: ev.notes ?? null,
      }));

      const telemetry = aggregateCycleConsumption({
        readings,
        lifecycleEvents,
        cycleStart: cycle.cycleStart,
        cycleEnd: cycle.cycleEnd,
        referenceDate: new Date(),
        allowSimulatedFallback: parsedBody.data.allowSimulated ?? false,
        allowCachedFallback: parsedBody.data.allowCached ?? true,
      });

      const tariffConfig = mapSupabaseTariffToConfig(tariffRes.data);
      const unitRoundingMode: UnitRoundingMode | undefined = parsedBody.data.unitRoundingMode;

      const currentEstimate = calculateTnDomesticTariff({
        totalUnitsKwh: telemetry.consumedKwh,
        consumerCategory: tariffConfig.consumerCategory,
        tariffConfig,
        billingPeriodStart: cycle.cycleStart,
        billingPeriodEnd: cycle.cycleEnd,
        unitRoundingMode,
      });

      const prevBillRow = prevBillRes.data;
      const prevUsageKwh =
        prevBillRow?.actual_units_kwh !== null && prevBillRow?.actual_units_kwh !== undefined
          ? Number(prevBillRow.actual_units_kwh)
          : null;
      const prevPaise =
        prevBillRow?.computed_paise !== null && prevBillRow?.computed_paise !== undefined
          ? Number(prevBillRow.computed_paise)
          : null;

      // 3. Call FastAPI /api/ai/predict-cycle (with deterministic pace fallback)
      const aiResponse = await aiService.predictCycleConsumption({
        consumer_id: device.id,
        actual_consumed_kwh: telemetry.consumedKwh,
        elapsed_days: cycle.elapsedDays,
        remaining_days: cycle.remainingDays,
        recent_daily_kwh: telemetry.recentDailyRatesKwh,
        previous_cycle_kwh: prevUsageKwh,
        threshold_units: currentEstimate.cliffImpact.thresholdUnits,
      });

      const dailyAverageKwh = aiResponse?.daily_average_kwh ?? telemetry.dailyAverageKwh;
      const projectedDailyKwh = aiResponse?.projected_daily_kwh ?? telemetry.dailyAverageKwh;
      const predictedRemainingKwh =
        aiResponse?.predicted_remaining_kwh ??
        Math.round(projectedDailyKwh * cycle.remainingDays * 1000) / 1000;
      const predictedTotalKwh =
        aiResponse?.predicted_total_kwh ??
        Math.round((telemetry.consumedKwh + predictedRemainingKwh) * 1000) / 1000;

      const predictedBill = calculateTnDomesticTariff({
        totalUnitsKwh: predictedTotalKwh,
        consumerCategory: tariffConfig.consumerCategory,
        tariffConfig,
        billingPeriodStart: cycle.cycleStart,
        billingPeriodEnd: cycle.cycleEnd,
        unitRoundingMode,
      });

      const alerts = evaluateBillingAlerts({
        actualConsumedKwh: telemetry.consumedKwh,
        predictedTotalKwh,
        dailyAverageKwh,
        previousCycleKwh: prevUsageKwh,
        cycleBudgetPaise: null,
        predictedBill,
        anomalyCount: telemetry.quality.anomalyCount,
      });

      const modelUsed = aiResponse?.model_used || 'LocalPaceFallback-v1.0';
      const evaluationMetrics = aiResponse?.evaluation_metrics || {
        uncertainty_range_supported: false,
        validation_note: 'AI HTTP service unavailable; deterministic elapsed pace fallback used.',
      };
      const storedProvenance =
        telemetry.authoritativeProvenance === 'NONE' ? 'LIVE' : telemetry.authoritativeProvenance;
      const tariffVersionUuid = uuidSchema.safeParse(tariffConfig.id).success
        ? tariffConfig.id
        : null;

      // 4. Persist prediction snapshot into public.bill_predictions under user RLS
      const { data: storedPrediction, error: insertErr } = await supabase
        .from('bill_predictions')
        .insert({
          user_id: req.supabaseAuth.userId,
          device_id: device.id,
          tariff_version_id: tariffVersionUuid,
          cycle_start: cycle.cycleStart.toISOString(),
          cycle_end: cycle.cycleEnd.toISOString(),
          actual_consumed_kwh: telemetry.consumedKwh,
          predicted_total_kwh: predictedTotalKwh,
          accrued_paise: currentEstimate.totalPaise,
          predicted_paise: predictedBill.totalPaise,
          predicted_tariff_bracket: predictedBill.eligibilityBranch,
          model_version: modelUsed,
          threshold_units: predictedBill.cliffImpact.thresholdUnits,
          crosses_500_cliff: predictedTotalKwh > predictedBill.cliffImpact.thresholdUnits,
          provenance: storedProvenance,
          metadata: {
            predictedRemainingKwh,
            dailyAverageKwh,
            projectedDailyKwh,
            uncertaintyRangeKwh: aiResponse?.uncertainty_range_kwh ?? null,
            evaluationMetrics,
            cliffJumpPaise: predictedBill.cliffImpact.cliffJumpPaise,
            alerts,
          },
        })
        .select('*')
        .single();

      if (insertErr) {
        sendSupabaseDbError(res, 'bill_predictions insert', insertErr);
        return;
      }

      const previousCycle = prevBillRow
        ? {
            billId: prevBillRow.id,
            billingPeriod: prevBillRow.cycle_start,
            usageKwh: prevUsageKwh,
            totalInr: prevPaise !== null ? paiseToInr(prevPaise) : null,
            totalPaise: prevPaise,
            reconciledActualInr:
              prevBillRow.official_bill_paise !== null &&
              prevBillRow.official_bill_paise !== undefined
                ? paiseToInr(Number(prevBillRow.official_bill_paise))
                : null,
            usageDeltaKwh:
              prevUsageKwh !== null
                ? Math.round((predictedTotalKwh - prevUsageKwh) * 1000) / 1000
                : null,
            amountDeltaInr:
              prevPaise !== null ? paiseToInr(predictedBill.totalPaise - prevPaise) : null,
          }
        : null;

      res.json({
        success: true,
        data: {
          device,
          consumerId: device.id,
          accountNumber: device.name,
          tariffCategory: tariffConfig.consumerCategory,
          cycle: {
            start: cycle.cycleStart.toISOString(),
            end: cycle.cycleEnd.toISOString(),
            label: cycle.label,
            totalDays: cycle.totalDays,
            elapsedDays: cycle.elapsedDays,
            remainingDays: cycle.remainingDays,
          },
          telemetry,
          currentEstimate,
          previousCycle,
          cycleBudgetInr: null,
          cycleBudgetPaise: null,
          prediction: {
            predictedRemainingKwh,
            predictedTotalKwh,
            dailyAverageKwh,
            projectedDailyKwh,
            likelyToExceed500: predictedTotalKwh > predictedBill.cliffImpact.thresholdUnits,
            unitsTo500Threshold:
              aiResponse?.units_to_threshold ??
              Math.max(
                0,
                Math.round(
                  (predictedBill.cliffImpact.thresholdUnits - telemetry.consumedKwh) * 1000
                ) / 1000
              ),
            modelUsed,
            uncertaintyRangeKwh: aiResponse?.uncertainty_range_kwh ?? null,
            evaluationMetrics,
            predictedBill,
          },
          alerts,
          storedPrediction,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  public getSupabaseDevicePredictions = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }

      const parsedDeviceId = uuidSchema.safeParse(req.params.deviceId);
      if (!parsedDeviceId.success) {
        res.status(400).json({ success: false, error: 'Invalid deviceId UUID' });
        return;
      }

      const parsedLimit = predictionsLimitSchema.safeParse(req.query);
      if (!parsedLimit.success) {
        res.status(400).json({
          success: false,
          error: parsedLimit.error.errors.map((e) => e.message).join('; '),
        });
        return;
      }

      const deviceId = parsedDeviceId.data;
      const limit = parsedLimit.data.limit ?? 25;
      const supabase = req.supabaseAuth.client;

      const { data: device, error: deviceErr } = await supabase
        .from('devices')
        .select('id, user_id, name')
        .eq('id', deviceId)
        .maybeSingle();

      if (deviceErr) {
        sendSupabaseDbError(res, 'device lookup', deviceErr);
        return;
      }
      if (!device) {
        res.status(404).json({ success: false, error: 'Device not found' });
        return;
      }

      const { data: predictions, error: predErr } = await supabase
        .from('bill_predictions')
        .select('*')
        .eq('device_id', deviceId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (predErr) {
        sendSupabaseDbError(res, 'bill_predictions query', predErr);
        return;
      }

      res.json({
        success: true,
        data: predictions || [],
      });
    } catch (error) {
      next(error);
    }
  };

  public listSupabaseTariffs = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }

      const supabase = req.supabaseAuth.client;
      const isAdmin = isSupabaseAdmin(req.supabaseAuth);

      const { data: versions, error: versionsErr } = await supabase
        .from('tariff_versions')
        .select(
          'id, code, category, status, verification_status, regulatory_order_ref, effective_from, fixed_charge_paise, min_charge_paise, currency, created_by, approved_by, approved_at, created_at, updated_at, tariff_slabs(id, bracket_type, slab_order, from_unit, to_unit, rate_paise, is_free_slab)'
        )
        .order('effective_from', { ascending: false })
        .order('created_at', { ascending: false });

      if (versionsErr) {
        sendSupabaseDbError(res, 'tariff_versions query', versionsErr);
        return;
      }

      let auditLogs: any[] = [];
      if (isAdmin) {
        const { data: logs, error: logsErr } = await supabase
          .from('tariff_audit_logs')
          .select('id, tariff_version_id, action, actor_id, actor_role, notes, created_at')
          .order('created_at', { ascending: false })
          .limit(50);
        if (logsErr) {
          sendSupabaseDbError(res, 'tariff_audit_logs query', logsErr);
          return;
        }
        auditLogs = logs || [];
      }

      const nowMs = Date.now();
      const activeVersion =
        (versions || []).find(
          (v: any) =>
            v.status === 'APPROVED' && new Date(v.effective_from).getTime() <= nowMs
        ) || null;

      res.json({
        success: true,
        data: {
          versions: versions || [],
          activeVersion,
          activeConfig: activeVersion
            ? mapSupabaseTariffToConfig(activeVersion)
            : DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
          auditLogs,
          isAdmin,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  public createSupabaseTariffDraft = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }
      if (!isSupabaseAdmin(req.supabaseAuth)) {
        res.status(403).json({
          success: false,
          error: 'Admin role required in app_metadata to create Supabase tariff drafts',
        });
        return;
      }

      const parsed = supabaseCreateDraftTariffSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.errors.map((e) => e.message).join('; '),
        });
        return;
      }

      const effectiveFromIso = parsed.data.effectiveFrom
        ? new Date(parsed.data.effectiveFrom).toISOString()
        : new Date().toISOString();
      const code =
        parsed.data.code?.trim() ||
        `TNPDCL-LT-IA-${new Date().getUTCFullYear()}-${Date.now().toString(36).toUpperCase()}`;

      const category = parsed.data.category || parsed.data.consumerCategory || 'LT-IA';
      const candidateConfig: TariffVersionConfig = {
        ...DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
        id: 'pending-draft',
        code,
        name: code,
        consumerCategory: category,
        effectiveFrom: effectiveFromIso,
        fixedChargePaise: parsed.data.fixedChargePaise,
        verificationStatus:
          parsed.data.verificationStatus ??
          (parsed.data.regulatoryOrderRef?.trim()
            ? 'VERIFIED'
            : 'PENDING_REGULATORY_VERIFICATION'),
        regulatoryOrderRef: parsed.data.regulatoryOrderRef ?? null,
        slabs: parsed.data.slabs,
      };

      const validationErrors = validateTariffConfig(candidateConfig);
      if (validationErrors.length > 0) {
        res.status(400).json({
          success: false,
          error: `Invalid tariff configuration: ${validationErrors.join('; ')}`,
        });
        return;
      }

      const supabase = req.supabaseAuth.client;
      const { data: createdVersion, error: insertVerErr } = await supabase
        .from('tariff_versions')
        .insert({
          code,
          category,
          status: 'DRAFT',
          verification_status: candidateConfig.verificationStatus,
          regulatory_order_ref: candidateConfig.regulatoryOrderRef,
          effective_from: effectiveFromIso,
          fixed_charge_paise: parsed.data.fixedChargePaise,
          min_charge_paise: parsed.data.minChargePaise,
          currency: 'INR',
          created_by: req.supabaseAuth.userId,
        })
        .select('*')
        .single();

      if (insertVerErr || !createdVersion) {
        sendSupabaseDbError(res, 'tariff_versions insert', insertVerErr);
        return;
      }

      const slabRows = parsed.data.slabs.map((s) => ({
        tariff_version_id: createdVersion.id,
        bracket_type: s.branch,
        slab_order: s.sortOrder,
        from_unit: s.fromUnit,
        to_unit: s.toUnit,
        rate_paise: s.ratePaise,
        is_free_slab: s.isFreeSlab,
      }));

      const { data: createdSlabs, error: insertSlabErr } = await supabase
        .from('tariff_slabs')
        .insert(slabRows)
        .select('*');

      if (insertSlabErr) {
        sendSupabaseDbError(res, 'tariff_slabs insert', insertSlabErr);
        return;
      }

      const { error: auditErr } = await supabase.from('tariff_audit_logs').insert({
        tariff_version_id: createdVersion.id,
        action: 'CREATED',
        actor_id: req.supabaseAuth.userId,
        actor_role: getSupabaseAppRole(req.supabaseAuth),
        notes:
          parsed.data.notes?.trim() ||
          `Created draft tariff version ${code} (${candidateConfig.verificationStatus}).`,
      });
      if (auditErr) {
        sendSupabaseDbError(res, 'tariff_audit_logs insert', auditErr);
        return;
      }

      res.status(201).json({
        success: true,
        data: {
          ...createdVersion,
          tariff_slabs: createdSlabs || slabRows,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  public approveSupabaseTariffVersion = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }
      if (!isSupabaseAdmin(req.supabaseAuth)) {
        res.status(403).json({
          success: false,
          error: 'Admin role required in app_metadata to approve Supabase tariff versions',
        });
        return;
      }

      const parsedId = uuidSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({ success: false, error: 'Invalid tariff version UUID' });
        return;
      }

      const parsedBody = supabaseApproveTariffSchema.safeParse(req.body ?? {});
      if (!parsedBody.success) {
        res.status(400).json({
          success: false,
          error: parsedBody.error.errors.map((e) => e.message).join('; '),
        });
        return;
      }

      const versionId = parsedId.data;
      const supabase = req.supabaseAuth.client;

      const { data: existing, error: fetchErr } = await supabase
        .from('tariff_versions')
        .select(
          'id, code, category, status, verification_status, regulatory_order_ref, effective_from, fixed_charge_paise, min_charge_paise, currency, tariff_slabs(bracket_type, slab_order, from_unit, to_unit, rate_paise, is_free_slab)'
        )
        .eq('id', versionId)
        .maybeSingle();

      if (fetchErr) {
        sendSupabaseDbError(res, 'tariff_versions lookup', fetchErr);
        return;
      }
      if (!existing) {
        res.status(404).json({ success: false, error: 'Tariff version not found' });
        return;
      }

      const slabValidationErrors = validateTariffConfig(mapSupabaseTariffToConfig(existing));
      if (!Array.isArray(existing.tariff_slabs) || existing.tariff_slabs.length === 0 || slabValidationErrors.length > 0) {
        res.status(400).json({
          success: false,
          error: `Cannot approve invalid tariff version: ${slabValidationErrors.join('; ') || 'missing slabs'}`,
        });
        return;
      }

      const providedOrderRef = parsedBody.data.regulatoryOrderRef?.trim();
      const nextOrderRef = providedOrderRef || existing.regulatory_order_ref || null;
      // Preserve existing VERIFIED status if already verified or a regulatory order ref is newly supplied
      const nextVerificationStatus =
        existing.verification_status === 'VERIFIED'
          ? 'VERIFIED'
          : parsedBody.data.verificationStatus ??
            (providedOrderRef ? 'VERIFIED' : 'PENDING_REGULATORY_VERIFICATION');

      const { data: priorApproved, error: priorErr } = await supabase
        .from('tariff_versions')
        .select('id, code')
        .neq('id', versionId)
        .eq('category', existing.category)
        .eq('status', 'APPROVED');

      if (priorErr) {
        sendSupabaseDbError(res, 'prior approved tariff lookup', priorErr);
        return;
      }

      if (priorApproved && priorApproved.length > 0) {
        const priorIds = priorApproved.map((p: any) => p.id);
        const { error: supersedeErr } = await supabase
          .from('tariff_versions')
          .update({ status: 'SUPERSEDED', updated_at: new Date().toISOString() })
          .in('id', priorIds);
        if (supersedeErr) {
          sendSupabaseDbError(res, 'tariff_versions supersede', supersedeErr);
          return;
        }
        await supabase.from('tariff_audit_logs').insert(
          priorApproved.map((p: any) => ({
            tariff_version_id: p.id,
            action: 'SUPERSEDED',
            actor_id: req.supabaseAuth!.userId,
            actor_role: getSupabaseAppRole(req.supabaseAuth!),
            notes: `Superseded by tariff version ${existing.code}.`,
          }))
        );
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: approveErr } = await supabase
        .from('tariff_versions')
        .update({
          status: 'APPROVED',
          verification_status: nextVerificationStatus,
          regulatory_order_ref: nextOrderRef,
          approved_by: req.supabaseAuth.userId,
          approved_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', versionId)
        .select(
          'id, code, category, status, verification_status, regulatory_order_ref, effective_from, fixed_charge_paise, min_charge_paise, currency, approved_by, approved_at, tariff_slabs(id, bracket_type, slab_order, from_unit, to_unit, rate_paise, is_free_slab)'
        )
        .single();

      if (approveErr || !updated) {
        sendSupabaseDbError(res, 'tariff_versions approve', approveErr);
        return;
      }

      const { error: auditErr } = await supabase.from('tariff_audit_logs').insert({
        tariff_version_id: versionId,
        action: 'APPROVED',
        actor_id: req.supabaseAuth.userId,
        actor_role: getSupabaseAppRole(req.supabaseAuth),
        notes:
          parsedBody.data.notes?.trim() ||
          `Approved tariff version ${existing.code} (${nextVerificationStatus}).`,
      });
      if (auditErr) {
        sendSupabaseDbError(res, 'tariff_audit_logs insert', auditErr);
        return;
      }

      res.json({
        success: true,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  public reconcileSupabaseBill = async (
    req: SupabaseAuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.supabaseAuth) {
        res.status(401).json({ success: false, error: 'Missing Authorization Bearer token' });
        return;
      }

      const parsed = supabaseReconcileBillSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.errors.map((e) => e.message).join('; '),
        });
        return;
      }

      const { deviceId, cycleStart, cycleEnd } = parsed.data;
      const officialAmountInr = parsed.data.officialBillAmountInr ?? parsed.data.actualAmountInr!;
      const officialPaise = inrToPaise(officialAmountInr);
      const supabase = req.supabaseAuth.client;
      const cycle = resolveBiMonthlyCycle(new Date(), cycleStart, cycleEnd);

      const { data: device, error: deviceErr } = await supabase
        .from('devices')
        .select('id, user_id, name')
        .eq('id', deviceId)
        .maybeSingle();

      if (deviceErr) {
        sendSupabaseDbError(res, 'device lookup', deviceErr);
        return;
      }
      if (!device) {
        res.status(404).json({ success: false, error: 'Device not found' });
        return;
      }
      if (device.user_id !== req.supabaseAuth.userId) {
        res.status(403).json({
          success: false,
          error: 'Access denied: cannot reconcile bill for another user device',
        });
        return;
      }

      let billedUnitsKwh = parsed.data.actualUnitsKwh ?? parsed.data.units;
      if (billedUnitsKwh === undefined) {
        const [logsRes, eventsRes] = await Promise.all([
          supabase
            .from('power_logs')
            .select('id, device_id, cumulative_kwh, provenance, is_duplicate, recorded_at')
            .eq('device_id', deviceId)
            .gte('recorded_at', cycle.cycleStart.toISOString())
            .lte('recorded_at', cycle.cycleEnd.toISOString())
            .order('recorded_at', { ascending: true }),
          supabase
            .from('meter_lifecycle_events')
            .select('id, device_id, event_type, previous_cumulative_kwh, new_baseline_kwh, effective_at')
            .eq('device_id', deviceId)
            .gte('effective_at', cycle.cycleStart.toISOString())
            .lte('effective_at', cycle.cycleEnd.toISOString())
            .order('effective_at', { ascending: true }),
        ]);
        if (logsRes.error) {
          sendSupabaseDbError(res, 'power_logs query', logsRes.error);
          return;
        }
        if (eventsRes.error) {
          sendSupabaseDbError(res, 'meter_lifecycle_events query', eventsRes.error);
          return;
        }
        const readings: RawMeterReadingInput[] = (logsRes.data || []).map((row: any) => ({
          id: String(row.id),
          meterId: row.device_id,
          value: row.cumulative_kwh !== null && row.cumulative_kwh !== undefined ? Number(row.cumulative_kwh) : 0,
          cumulativeKwh: row.cumulative_kwh !== null && row.cumulative_kwh !== undefined ? Number(row.cumulative_kwh) : null,
          timestamp: row.recorded_at,
          provenance: row.provenance || 'LIVE',
          isDuplicate: Boolean(row.is_duplicate),
        }));
        const lifecycleEvents: MeterLifecycleEventInput[] = (eventsRes.data || []).map((ev: any) => ({
          id: ev.id,
          meterId: ev.device_id,
          eventType: ev.event_type,
          previousReadingKwh: ev.previous_cumulative_kwh !== null && ev.previous_cumulative_kwh !== undefined ? Number(ev.previous_cumulative_kwh) : null,
          newBaselineKwh: ev.new_baseline_kwh !== null && ev.new_baseline_kwh !== undefined ? Number(ev.new_baseline_kwh) : 0,
          effectiveAt: ev.effective_at,
        }));
        const telemetry = aggregateCycleConsumption({
          readings,
          lifecycleEvents,
          cycleStart: cycle.cycleStart,
          cycleEnd: cycle.cycleEnd,
          referenceDate: new Date(),
        });
        billedUnitsKwh = telemetry.consumedKwh;
      }

      const { data: tariffRow, error: tariffErr } = await supabase
        .from('tariff_versions')
        .select(
          'id, code, category, status, verification_status, regulatory_order_ref, effective_from, fixed_charge_paise, currency, tariff_slabs(bracket_type, slab_order, from_unit, to_unit, rate_paise, is_free_slab)'
        )
        .eq('status', 'APPROVED')
        .lte('effective_from', cycle.cycleStart.toISOString())
        .order('effective_from', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (tariffErr) {
        sendSupabaseDbError(res, 'tariff_versions query', tariffErr);
        return;
      }

      const tariffConfig = mapSupabaseTariffToConfig(tariffRow);
      const calculated = calculateTnDomesticTariff({
        totalUnitsKwh: billedUnitsKwh,
        consumerCategory: tariffConfig.consumerCategory,
        tariffConfig,
        billingPeriodStart: cycle.cycleStart,
        billingPeriodEnd: cycle.cycleEnd,
      });

      const tariffVersionUuid = uuidSchema.safeParse(tariffConfig.id).success
        ? tariffConfig.id
        : null;
      const variancePaise = officialPaise - calculated.totalPaise;
      const verificationStatus =
        tariffConfig.verificationStatus === 'VERIFIED'
          ? 'VERIFIED'
          : 'PENDING_REGULATORY_VERIFICATION';
      const nowIso = new Date().toISOString();

      const { data: bill, error: upsertErr } = await supabase
        .from('bills')
        .upsert(
          {
            user_id: req.supabaseAuth.userId,
            device_id: device.id,
            tariff_version_id: tariffVersionUuid,
            cycle_start: cycle.cycleStart.toISOString(),
            cycle_end: cycle.cycleEnd.toISOString(),
            actual_units_kwh: calculated.billedUnitsKwh,
            computed_paise: calculated.totalPaise,
            official_bill_paise: officialPaise,
            variance_paise: variancePaise,
            tariff_verification_status: verificationStatus,
            regulatory_order_ref: tariffConfig.regulatoryOrderRef ?? null,
            status: 'RECONCILED',
            reconciled_at: nowIso,
          },
          { onConflict: 'device_id,cycle_start,cycle_end' }
        )
        .select('*')
        .single();

      if (upsertErr || !bill) {
        sendSupabaseDbError(res, 'bills upsert', upsertErr);
        return;
      }

      res.json({
        success: true,
        data: {
          bill,
          estimatedInr: calculated.totalInr,
          officialInr: paiseToInr(officialPaise),
          actualInr: paiseToInr(officialPaise),
          varianceInr: paiseToInr(variancePaise),
          variancePaise,
          tariffVerificationStatus: bill.tariff_verification_status,
          regulatoryOrderRef: bill.regulatory_order_ref ?? null,
        },
      });
    } catch (error) {
      next(error);
    }
  };
}

export const integrationController = new IntegrationController();
