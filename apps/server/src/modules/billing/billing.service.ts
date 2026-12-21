import prisma from '../../config/database';
import logger from '../../config/logger';
import { AppError } from '../../middleware/errorHandler';
import { aiService } from '../../services/ai.service';
import {
  TariffCalculationResult,
  UnitRoundingMode,
  calculateTnDomesticTariff,
  inrToPaise,
  paiseToInr,
} from './tariff.engine';
import { tariffVersionService } from './tariff.service';
import {
  MeterLifecycleEventInput,
  RawMeterReadingInput,
  aggregateCycleConsumption,
  resolveBiMonthlyCycle,
} from './meterCycle.aggregator';
import { evaluateBillingAlerts, syncBillingAlertsToDb } from './billing.alerts';

export interface RequestUserContext {
  id: string;
  role: string;
  email?: string;
}

export interface CycleBillEstimatePayload {
  consumerId: string;
  accountNumber: string;
  tariffCategory: string;
  cycle: {
    start: string;
    end: string;
    label: string;
    totalDays: number;
    elapsedDays: number;
    remainingDays: number;
  };
  telemetry: ReturnType<typeof aggregateCycleConsumption>;
  currentEstimate: TariffCalculationResult;
  previousCycle: {
    billId: string | null;
    billingPeriod: string | null;
    usageKwh: number | null;
    totalInr: number | null;
    totalPaise: number | null;
    reconciledActualInr: number | null;
    usageDeltaKwh: number | null;
    amountDeltaInr: number | null;
  } | null;
  cycleBudgetInr: number | null;
  cycleBudgetPaise: number | null;
}

export interface EBillPredictionPayload extends CycleBillEstimatePayload {
  prediction: {
    predictedRemainingKwh: number;
    predictedTotalKwh: number;
    dailyAverageKwh: number;
    projectedDailyKwh: number;
    likelyToExceed500: boolean;
    unitsTo500Threshold: number;
    modelUsed: string;
    uncertaintyRangeKwh: {
      low_kwh: number;
      high_kwh: number;
      half_width_kwh: number;
      confidence_level: number;
    } | null;
    evaluationMetrics: Record<string, any>;
    predictedBill: TariffCalculationResult;
  };
  alerts: ReturnType<typeof evaluateBillingAlerts>;
}

export class BillingService {
  /**
   * Resolves a ConsumerProfile and validates strict ownership for CONSUMER callers.
   * Accepts either ConsumerProfile.id or User.id when caller owns the profile.
   */
  public async resolveAndAuthorizeConsumer(
    requestUser: RequestUserContext,
    consumerIdOrMe: string
  ) {
    const isPrivileged = requestUser.role === 'ADMIN' || requestUser.role === 'UTILITY_OFFICER';

    const consumer =
      consumerIdOrMe === 'me'
        ? await prisma.consumerProfile.findUnique({
            where: { userId: requestUser.id },
            include: { meters: { select: { id: true, serialNumber: true, type: true, status: true } } },
          })
        : await prisma.consumerProfile.findFirst({
            where: {
              OR: [{ id: consumerIdOrMe }, { userId: consumerIdOrMe }],
            },
            include: { meters: { select: { id: true, serialNumber: true, type: true, status: true } } },
          });

    if (!consumer) {
      throw new AppError('Consumer profile not found', 404);
    }

    if (!isPrivileged && consumer.userId !== requestUser.id) {
      throw new AppError('Access denied: you do not own this consumer billing account', 403);
    }

    return consumer;
  }

  public async authorizeMeterAccess(requestUser: RequestUserContext, meterId: string) {
    const isPrivileged = requestUser.role === 'ADMIN' || requestUser.role === 'UTILITY_OFFICER';
    const meter = await prisma.meter.findUnique({
      where: { id: meterId },
      include: { consumer: { select: { id: true, userId: true } } },
    });
    if (!meter) {
      throw new AppError('Meter not found', 404);
    }
    if (!isPrivileged && meter.consumer?.userId !== requestUser.id) {
      throw new AppError('Access denied: you do not own this meter', 403);
    }
    return meter;
  }

  /**
   * Generates a bi-monthly INR bill for a consumer using the active TNPDCL LT-IA tariff engine.
   */
  public async generateBill(consumerId: string, month: number, year: number): Promise<any> {
    const consumer = await prisma.consumerProfile.findUnique({
      where: { id: consumerId },
      include: { meters: { select: { id: true } } },
    });

    if (!consumer) throw new AppError('Consumer not found', 404);

    const refDate = new Date(Date.UTC(year, Math.max(0, month - 1), 15));
    const cycle = resolveBiMonthlyCycle(refDate);
    const tariffConfig = await tariffVersionService.getActiveTariffConfig(
      consumer.tariffCategory || 'LT-IA Domestic',
      refDate
    );

    const meterIds = consumer.meters.map((m) => m.id);
    const readings = meterIds.length
      ? await prisma.meterReading.findMany({
          where: {
            meterId: { in: meterIds },
            deletedAt: null,
            timestamp: { gte: cycle.cycleStart, lte: cycle.cycleEnd },
          },
          orderBy: { timestamp: 'asc' },
        })
      : [];

    const lifecycleEvents = meterIds.length
      ? await prisma.meterLifecycleEvent.findMany({
          where: {
            meterId: { in: meterIds },
            effectiveAt: { gte: cycle.cycleStart, lte: cycle.cycleEnd },
          },
          orderBy: { effectiveAt: 'asc' },
        })
      : [];

    const aggregation = aggregateCycleConsumption({
      readings: readings as RawMeterReadingInput[],
      lifecycleEvents: lifecycleEvents as MeterLifecycleEventInput[],
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      referenceDate: cycle.cycleEnd,
    });

    const calculated = calculateTnDomesticTariff({
      totalUnitsKwh: aggregation.consumedKwh,
      consumerCategory: consumer.tariffCategory || 'LT-IA Domestic',
      tariffConfig,
      billingPeriodStart: cycle.cycleStart,
      billingPeriodEnd: cycle.cycleEnd,
    });

    const dueDate = new Date(cycle.cycleEnd);
    dueDate.setUTCDate(dueDate.getUTCDate() + 15);

    const tariffVersionId =
      tariffConfig.id === 'default-tnpdcl-lt-ia-2026-v1' ? null : tariffConfig.id;

    const existingBill = await prisma.bill.findFirst({
      where: {
        consumerId,
        billingPeriod: cycle.cycleStart,
      },
    });

    const billPayload = {
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      billingDays: cycle.totalDays,
      currency: 'INR',
      tariffVersionId,
      eligibilityBranch: calculated.eligibilityBranch,
      freeUnitsApplied: calculated.freeUnitsConsumed,
      totalUsageKwh: calculated.billedUnitsKwh,
      peakUsageKwh: 0,
      offPeakUsageKwh: calculated.billedUnitsKwh,
      baseCost: calculated.fixedChargesInr,
      peakCost: 0,
      offPeakCost: calculated.energyChargesInr,
      totalAmount: calculated.totalInr,
      energyChargesPaise: calculated.energyChargesPaise,
      fixedChargesPaise: calculated.fixedChargesPaise,
      taxChargesPaise: calculated.taxChargesPaise,
      totalPaise: calculated.totalPaise,
      slabBreakdownJson: calculated.slabs as any,
      provenanceBreakdown: aggregation.byProvenance as any,
      budgetLimitPaise: consumer.cycleBudgetPaise ?? null,
      dueDate,
    };

    if (existingBill) {
      const nextStatus =
        existingBill.status === 'PAID' || existingBill.reconciledAt
          ? 'PAID'
          : calculated.totalPaise === 0
            ? 'PAID'
            : 'PENDING';
      return prisma.bill.update({
        where: { id: existingBill.id },
        data: {
          ...billPayload,
          status: nextStatus,
        },
      });
    }

    return prisma.bill.create({
      data: {
        consumerId,
        billingPeriod: cycle.cycleStart,
        ...billPayload,
        status: calculated.totalPaise === 0 ? 'PAID' : 'PENDING',
      },
    });
  }

  public async generateAllBills(
    month: number,
    year: number
  ): Promise<{
    generated: number;
    failed: number;
    errors: Array<{ consumerId: string; error: string }>;
  }> {
    const consumers = await prisma.consumerProfile.findMany({ select: { id: true } });
    let generated = 0;
    const errors: Array<{ consumerId: string; error: string }> = [];

    for (const consumer of consumers) {
      try {
        await this.generateBill(consumer.id, month, year);
        generated++;
      } catch (err: any) {
        const message = err?.message || 'Unknown error generating bill';
        logger.warn(`Failed to generate bill for consumer ${consumer.id}: ${message}`);
        errors.push({ consumerId: consumer.id, error: message });
      }
    }

    return { generated, failed: errors.length, errors };
  }

  public async getConsumerBills(consumerId: string): Promise<any[]> {
    const bills = await prisma.bill.findMany({
      where: { consumerId },
      orderBy: { billingPeriod: 'desc' },
      include: {
        tariffVersion: {
          select: {
            id: true,
            code: true,
            name: true,
            versionNumber: true,
            verificationStatus: true,
          },
        },
        consumer: {
          select: {
            id: true,
            accountNumber: true,
            tariffCategory: true,
            cycleBudgetPaise: true,
          },
        },
      },
    });

    return bills.map((bill) => {
      const totalPaise = bill.totalPaise > 0 ? bill.totalPaise : inrToPaise(bill.totalAmount);
      const reconciledDiffPaise =
        bill.reconciledActualPaise !== null && bill.reconciledActualPaise !== undefined
          ? bill.reconciledActualPaise - totalPaise
          : null;

      return {
        ...bill,
        currency: bill.currency || 'INR',
        totalPaise,
        reconciledVariancePaise: reconciledDiffPaise,
        reconciledVarianceInr: reconciledDiffPaise !== null ? paiseToInr(reconciledDiffPaise) : null,
      };
    });
  }

  public async getTariffPlans(): Promise<any[]> {
    return tariffVersionService.listTariffVersions();
  }

  /**
   * Direct reusable deterministic tariff calculation endpoint helper.
   */
  public async calculateTariff(params: {
    totalUnitsKwh: number;
    consumerCategory?: string;
    tariffVersionId?: string;
    effectiveDate?: string | Date;
    unitRoundingMode?: UnitRoundingMode;
  }): Promise<TariffCalculationResult> {
    const refDate = params.effectiveDate ? new Date(params.effectiveDate) : new Date();
    const tariffConfig = params.tariffVersionId
      ? await tariffVersionService.getTariffVersionById(params.tariffVersionId)
      : await tariffVersionService.getActiveTariffConfig(
          params.consumerCategory || 'LT-IA Domestic',
          refDate
        );

    return calculateTnDomesticTariff({
      totalUnitsKwh: params.totalUnitsKwh,
      consumerCategory: params.consumerCategory || tariffConfig.consumerCategory,
      tariffConfig,
      unitRoundingMode: params.unitRoundingMode,
    });
  }

  /**
   * Builds current cycle meter telemetry aggregation + accrued bill estimate + previous cycle baseline.
   */
  public async getCurrentCycleEstimate(params: {
    requestUser: RequestUserContext;
    consumerId: string;
    meterId?: string;
    cycleStart?: string;
    cycleEnd?: string;
    tariffVersionId?: string;
    allowSimulated?: boolean;
    allowCached?: boolean;
    unitRoundingMode?: UnitRoundingMode;
  }): Promise<CycleBillEstimatePayload> {
    const { payload } = await this.computeCycleEstimateWithContext(params);
    return payload;
  }

  private async computeCycleEstimateWithContext(params: {
    requestUser: RequestUserContext;
    consumerId: string;
    meterId?: string;
    cycleStart?: string;
    cycleEnd?: string;
    tariffVersionId?: string;
    allowSimulated?: boolean;
    allowCached?: boolean;
    unitRoundingMode?: UnitRoundingMode;
  }): Promise<{
    payload: CycleBillEstimatePayload;
    consumerUserId: string;
    defaultMeterId: string | null;
  }> {
    const consumer = await this.resolveAndAuthorizeConsumer(params.requestUser, params.consumerId);

    if (params.meterId) {
      const meter = await this.authorizeMeterAccess(params.requestUser, params.meterId);
      if (meter.consumerId !== consumer.id) {
        throw new AppError('Meter does not belong to the specified consumer', 403);
      }
    }

    const cycle = resolveBiMonthlyCycle(new Date(), params.cycleStart, params.cycleEnd);
    const tariffConfig = params.tariffVersionId
      ? await tariffVersionService.getTariffVersionById(params.tariffVersionId)
      : await tariffVersionService.getActiveTariffConfig(
          consumer.tariffCategory || 'LT-IA Domestic',
          cycle.cycleStart
        );

    const targetMeterIds = params.meterId ? [params.meterId] : consumer.meters.map((m) => m.id);

    const readings = targetMeterIds.length
      ? await prisma.meterReading.findMany({
          where: {
            meterId: { in: targetMeterIds },
            deletedAt: null,
            timestamp: { gte: cycle.cycleStart, lte: cycle.cycleEnd },
          },
          orderBy: { timestamp: 'asc' },
        })
      : [];

    const lifecycleEvents = targetMeterIds.length
      ? await prisma.meterLifecycleEvent.findMany({
          where: {
            meterId: { in: targetMeterIds },
            effectiveAt: { gte: cycle.cycleStart, lte: cycle.cycleEnd },
          },
          orderBy: { effectiveAt: 'asc' },
        })
      : [];

    const telemetry = aggregateCycleConsumption({
      readings: readings as RawMeterReadingInput[],
      lifecycleEvents: lifecycleEvents as MeterLifecycleEventInput[],
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      referenceDate: new Date(),
      allowSimulatedFallback: params.allowSimulated ?? false,
      allowCachedFallback: params.allowCached ?? true,
    });

    const currentEstimate = calculateTnDomesticTariff({
      totalUnitsKwh: telemetry.consumedKwh,
      consumerCategory: consumer.tariffCategory || 'LT-IA Domestic',
      tariffConfig,
      billingPeriodStart: cycle.cycleStart,
      billingPeriodEnd: cycle.cycleEnd,
      unitRoundingMode: params.unitRoundingMode,
    });

    const prevBill = await prisma.bill.findFirst({
      where: {
        consumerId: consumer.id,
        billingPeriod: { lt: cycle.cycleStart },
      },
      orderBy: { billingPeriod: 'desc' },
    });

    const prevPaise = prevBill
      ? prevBill.totalPaise > 0
        ? prevBill.totalPaise
        : inrToPaise(prevBill.totalAmount)
      : null;

    const previousCycle = prevBill
      ? {
          billId: prevBill.id,
          billingPeriod: prevBill.billingPeriod.toISOString(),
          usageKwh: prevBill.totalUsageKwh,
          totalInr: paiseToInr(prevPaise!),
          totalPaise: prevPaise,
          reconciledActualInr:
            prevBill.reconciledActualPaise !== null && prevBill.reconciledActualPaise !== undefined
              ? paiseToInr(prevBill.reconciledActualPaise)
              : null,
          usageDeltaKwh: Math.round((telemetry.consumedKwh - prevBill.totalUsageKwh) * 1000) / 1000,
          amountDeltaInr: paiseToInr(currentEstimate.totalPaise - prevPaise!),
        }
      : null;

    return {
      payload: {
        consumerId: consumer.id,
        accountNumber: consumer.accountNumber,
        tariffCategory: consumer.tariffCategory || 'LT-IA Domestic',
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
        cycleBudgetInr:
          consumer.cycleBudgetPaise !== null && consumer.cycleBudgetPaise !== undefined
            ? paiseToInr(consumer.cycleBudgetPaise)
            : null,
        cycleBudgetPaise: consumer.cycleBudgetPaise ?? null,
      },
      consumerUserId: consumer.userId,
      defaultMeterId: consumer.meters?.[0]?.id ?? null,
    };
  }

  /**
   * Integrates AI remaining/total kWh prediction with the deterministic TNPDCL tariff engine
   * and evaluates 500-unit cliff & budget threshold alerts.
   */
  public async predictCycleEBill(params: {
    requestUser: RequestUserContext;
    consumerId: string;
    meterId?: string;
    cycleStart?: string;
    cycleEnd?: string;
    tariffVersionId?: string;
    allowSimulated?: boolean;
    allowCached?: boolean;
    unitRoundingMode?: UnitRoundingMode;
    persistSnapshot?: boolean;
  }): Promise<EBillPredictionPayload> {
    const {
      payload: estimate,
      consumerUserId,
      defaultMeterId,
    } = await this.computeCycleEstimateWithContext(params);
    const { telemetry, cycle, currentEstimate, previousCycle } = estimate;

    const aiResponse = await aiService.predictCycleConsumption({
      consumer_id: estimate.consumerId,
      actual_consumed_kwh: telemetry.consumedKwh,
      elapsed_days: cycle.elapsedDays,
      remaining_days: cycle.remainingDays,
      recent_daily_kwh: telemetry.recentDailyRatesKwh,
      previous_cycle_kwh: previousCycle?.usageKwh ?? null,
      threshold_units: currentEstimate.cliffImpact.thresholdUnits,
    });

    const dailyAverageKwh =
      aiResponse?.daily_average_kwh ?? telemetry.dailyAverageKwh;
    const projectedDailyKwh =
      aiResponse?.projected_daily_kwh ?? telemetry.dailyAverageKwh;
    const predictedRemainingKwh =
      aiResponse?.predicted_remaining_kwh ??
      Math.round(projectedDailyKwh * cycle.remainingDays * 1000) / 1000;
    const predictedTotalKwh =
      aiResponse?.predicted_total_kwh ??
      Math.round((telemetry.consumedKwh + predictedRemainingKwh) * 1000) / 1000;

    const tariffConfig = params.tariffVersionId
      ? await tariffVersionService.getTariffVersionById(params.tariffVersionId)
      : await tariffVersionService.getActiveTariffConfig(
          estimate.tariffCategory,
          new Date(cycle.start)
        );

    const predictedBill = calculateTnDomesticTariff({
      totalUnitsKwh: predictedTotalKwh,
      consumerCategory: estimate.tariffCategory,
      tariffConfig,
      billingPeriodStart: cycle.start,
      billingPeriodEnd: cycle.end,
      unitRoundingMode: params.unitRoundingMode,
    });

    const anomalyCount = telemetry.quality.anomalyCount ?? 0;
    const alerts = evaluateBillingAlerts({
      actualConsumedKwh: telemetry.consumedKwh,
      predictedTotalKwh,
      dailyAverageKwh,
      previousCycleKwh: previousCycle?.usageKwh ?? null,
      cycleBudgetPaise: estimate.cycleBudgetPaise,
      predictedBill,
      anomalyCount,
    });

    // Persist snapshot & alerts (non-fatal)
    if (params.persistSnapshot !== false) {
      await syncBillingAlertsToDb({
        userId: consumerUserId,
        meterId: params.meterId || defaultMeterId,
        cycleStart: new Date(cycle.start),
        alerts,
      });

      try {
        await prisma.billPrediction.create({
          data: {
            consumerId: estimate.consumerId,
            month: new Date(cycle.start),
            cycleStart: new Date(cycle.start),
            cycleEnd: new Date(cycle.end),
            tariffVersionId:
              tariffConfig.id === 'default-tnpdcl-lt-ia-2026-v1' ? null : tariffConfig.id,
            predictedAmount: predictedBill.totalInr,
            predictedPaise: predictedBill.totalPaise,
            predictedUsage: predictedTotalKwh,
            actualUsage: telemetry.consumedKwh,
            actualConsumedKwh: telemetry.consumedKwh,
            predictedRemainingKwh,
            dailyAverageKwh,
            remainingDays: cycle.remainingDays,
            eligibilityBranch: predictedBill.eligibilityBranch,
            crossingRisk500: predictedTotalKwh > predictedBill.cliffImpact.thresholdUnits,
            financialImpactPaise: predictedBill.cliffImpact.cliffJumpPaise,
            provenanceSummary: {
              authoritativeProvenance: telemetry.authoritativeProvenance,
              liveKwh: telemetry.liveKwh,
              simulatedKwh: telemetry.simulatedKwh,
              cachedKwh: telemetry.cachedKwh,
              mixedProvenanceDetected: telemetry.mixedProvenanceDetected,
            },
            modelVersion: aiResponse?.model_used || 'LocalPaceFallback-v1.0',
          },
        });
      } catch {
        // Do not block API response if DB prediction log write fails
      }
    }

    const updatedPrevCycle = previousCycle
      ? {
          ...previousCycle,
          usageDeltaKwh:
            previousCycle.usageKwh !== null
              ? Math.round((predictedTotalKwh - previousCycle.usageKwh) * 1000) / 1000
              : null,
          amountDeltaInr:
            previousCycle.totalPaise !== null
              ? paiseToInr(predictedBill.totalPaise - previousCycle.totalPaise)
              : null,
        }
      : null;

    return {
      ...estimate,
      previousCycle: updatedPrevCycle,
      prediction: {
        predictedRemainingKwh,
        predictedTotalKwh,
        dailyAverageKwh,
        projectedDailyKwh,
        likelyToExceed500: predictedTotalKwh > predictedBill.cliffImpact.thresholdUnits,
        unitsTo500Threshold:
          aiResponse?.units_to_threshold ??
          Math.max(0, Math.round((predictedBill.cliffImpact.thresholdUnits - telemetry.consumedKwh) * 1000) / 1000),
        modelUsed: aiResponse?.model_used || 'LocalPaceFallback-v1.0',
        uncertaintyRangeKwh: aiResponse?.uncertainty_range_kwh ?? null,
        evaluationMetrics: aiResponse?.evaluation_metrics || {
          uncertainty_range_supported: false,
          validation_note: 'AI HTTP service unavailable; deterministic elapsed pace fallback used.',
        },
        predictedBill,
      },
      alerts,
    };
  }

  public async getPredictionHistory(requestUser: RequestUserContext, consumerId: string, limit = 25) {
    const consumer = await this.resolveAndAuthorizeConsumer(requestUser, consumerId);
    return prisma.billPrediction.findMany({
      where: { consumerId: consumer.id, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 100),
    });
  }

  public async updateConsumerBudget(
    requestUser: RequestUserContext,
    consumerId: string,
    budgetInr: number | null
  ) {
    const consumer = await this.resolveAndAuthorizeConsumer(requestUser, consumerId);
    const cycleBudgetPaise = budgetInr === null ? null : inrToPaise(budgetInr);
    if (cycleBudgetPaise !== null && cycleBudgetPaise < 0) {
      throw new AppError('Budget threshold must be non-negative', 400);
    }
    return prisma.consumerProfile.update({
      where: { id: consumer.id },
      data: { cycleBudgetPaise },
      select: { id: true, accountNumber: true, cycleBudgetPaise: true },
    });
  }

  public async recordMeterLifecycleEvent(params: {
    requestUser: RequestUserContext;
    meterId: string;
    eventType: 'DEVICE_RESTART' | 'METER_REPLACEMENT' | 'COUNTER_RESET' | 'CYCLE_BOUNDARY';
    previousReadingKwh?: number;
    newBaselineKwh?: number;
    effectiveAt?: string;
    notes?: string;
  }) {
    if (params.requestUser.role === 'CONSUMER') {
      if (params.eventType !== 'DEVICE_RESTART') {
        throw new AppError(
          'Only administrators or utility officers can record meter replacements, counter resets, or cycle boundaries',
          403
        );
      }
      if (
        params.previousReadingKwh !== undefined ||
        (params.newBaselineKwh !== undefined && params.newBaselineKwh !== 0)
      ) {
        throw new AppError(
          'Consumers cannot specify custom baseline or previous reading overrides on lifecycle events',
          403
        );
      }
    }

    const effectiveAt = params.effectiveAt ? new Date(params.effectiveAt) : new Date();
    if (Number.isNaN(effectiveAt.getTime())) {
      throw new AppError('Invalid effectiveAt timestamp', 400);
    }

    await this.authorizeMeterAccess(params.requestUser, params.meterId);
    return prisma.meterLifecycleEvent.create({
      data: {
        meterId: params.meterId,
        eventType: params.eventType,
        previousReadingKwh: params.previousReadingKwh ?? null,
        newBaselineKwh: params.newBaselineKwh ?? 0,
        effectiveAt,
        notes: params.notes || null,
        recordedBy: params.requestUser.id,
      },
    });
  }

  /**
   * Reconciles an actual TNPDCL utility bill against calculated/predicted figures.
   */
  public async reconcileBill(params: {
    requestUser: RequestUserContext;
    billId?: string;
    consumerId?: string;
    cycleStart?: string;
    cycleEnd?: string;
    actualAmountInr: number;
    actualUnitsKwh?: number;
    notes?: string;
  }) {
    const actualPaise = inrToPaise(params.actualAmountInr);
    if (actualPaise < 0) {
      throw new AppError('Actual bill amount cannot be negative', 400);
    }

    if (params.billId) {
      const existing = await prisma.bill.findUnique({
        where: { id: params.billId },
        include: { consumer: { select: { id: true, userId: true } } },
      });
      if (!existing) throw new AppError('Bill not found', 404);
      const isPrivileged =
        params.requestUser.role === 'ADMIN' || params.requestUser.role === 'UTILITY_OFFICER';
      if (!isPrivileged && existing.consumer.userId !== params.requestUser.id) {
        throw new AppError('Access denied: cannot reconcile another consumer bill', 403);
      }

      const estimatedPaise =
        existing.totalPaise > 0 ? existing.totalPaise : inrToPaise(existing.totalAmount);

      const updated = await prisma.bill.update({
        where: { id: existing.id },
        data: {
          reconciledActualPaise: actualPaise,
          reconciledActualUnits: params.actualUnitsKwh ?? existing.totalUsageKwh,
          reconciledAt: new Date(),
          reconciliationNotes: params.notes || null,
          status: 'PAID',
        },
      });

      return {
        bill: updated,
        estimatedInr: paiseToInr(estimatedPaise),
        actualInr: paiseToInr(actualPaise),
        varianceInr: paiseToInr(actualPaise - estimatedPaise),
        varianceUnitsKwh:
          params.actualUnitsKwh !== undefined
            ? Math.round((params.actualUnitsKwh - existing.totalUsageKwh) * 1000) / 1000
            : null,
      };
    }

    // Upsert & reconcile a cycle bill entry so duplicate bills are never created for the same cycle
    const consumer = await this.resolveAndAuthorizeConsumer(
      params.requestUser,
      params.consumerId || 'me'
    );
    const cycle = resolveBiMonthlyCycle(new Date(), params.cycleStart, params.cycleEnd);
    const estimate = await this.getCurrentCycleEstimate({
      requestUser: params.requestUser,
      consumerId: consumer.id,
      cycleStart: cycle.cycleStart.toISOString(),
      cycleEnd: cycle.cycleEnd.toISOString(),
    });

    const tariffVersionId =
      estimate.currentEstimate.tariffVersion.id === 'default-tnpdcl-lt-ia-2026-v1'
        ? null
        : estimate.currentEstimate.tariffVersion.id;

    const existingCycleBill = await prisma.bill.findFirst({
      where: {
        consumerId: consumer.id,
        billingPeriod: cycle.cycleStart,
      },
    });

    const billData = {
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      billingDays: cycle.totalDays,
      currency: 'INR',
      tariffVersionId,
      eligibilityBranch: estimate.currentEstimate.eligibilityBranch,
      freeUnitsApplied: estimate.currentEstimate.freeUnitsConsumed,
      totalUsageKwh: estimate.currentEstimate.billedUnitsKwh,
      peakUsageKwh: 0,
      offPeakUsageKwh: estimate.currentEstimate.billedUnitsKwh,
      baseCost: estimate.currentEstimate.fixedChargesInr,
      peakCost: 0,
      offPeakCost: estimate.currentEstimate.energyChargesInr,
      totalAmount: estimate.currentEstimate.totalInr,
      energyChargesPaise: estimate.currentEstimate.energyChargesPaise,
      fixedChargesPaise: estimate.currentEstimate.fixedChargesPaise,
      taxChargesPaise: estimate.currentEstimate.taxChargesPaise,
      totalPaise: estimate.currentEstimate.totalPaise,
      slabBreakdownJson: estimate.currentEstimate.slabs as any,
      provenanceBreakdown: estimate.telemetry.byProvenance as any,
      budgetLimitPaise: estimate.cycleBudgetPaise ?? null,
      reconciledActualPaise: actualPaise,
      reconciledActualUnits: params.actualUnitsKwh ?? estimate.currentEstimate.billedUnitsKwh,
      reconciledAt: new Date(),
      reconciliationNotes: params.notes || null,
      dueDate: cycle.cycleEnd,
      status: 'PAID',
    };

    const bill = existingCycleBill
      ? await prisma.bill.update({
          where: { id: existingCycleBill.id },
          data: billData,
        })
      : await prisma.bill.create({
          data: {
            consumerId: consumer.id,
            billingPeriod: cycle.cycleStart,
            ...billData,
          },
        });

    return {
      bill,
      estimatedInr: estimate.currentEstimate.totalInr,
      actualInr: paiseToInr(actualPaise),
      varianceInr: paiseToInr(actualPaise - estimate.currentEstimate.totalPaise),
      varianceUnitsKwh:
        params.actualUnitsKwh !== undefined
          ? Math.round((params.actualUnitsKwh - estimate.currentEstimate.billedUnitsKwh) * 1000) / 1000
          : null,
    };
  }
}

export const billingService = new BillingService();
