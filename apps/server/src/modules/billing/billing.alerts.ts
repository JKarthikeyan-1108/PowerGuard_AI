import prisma from '../../config/database';
import { alertsService } from '../alerts/alerts.service';
import { TariffCalculationResult, formatInr } from './tariff.engine';

export interface EvaluatedBillingAlert {
  type:
    | 'THRESHOLD_APPROACHING'
    | 'THRESHOLD_EXCEEDED'
    | 'HIGH_CONSUMPTION'
    | 'BUDGET_EXCEEDED'
    | 'ANOMALY_DETECTED';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  description: string;
  financialImpactPaise?: number;
  metadata?: Record<string, any>;
}

/**
 * Pure deterministic evaluator for TNPDCL domestic billing & 500-unit subsidy cliff alerts.
 */
export function evaluateBillingAlerts(params: {
  actualConsumedKwh: number;
  predictedTotalKwh: number;
  dailyAverageKwh: number;
  previousCycleKwh?: number | null;
  previousCycleDays?: number;
  cycleBudgetPaise?: number | null;
  predictedBill: TariffCalculationResult;
  anomalyCount?: number;
}): EvaluatedBillingAlert[] {
  const alerts: EvaluatedBillingAlert[] = [];
  const threshold = params.predictedBill.cliffImpact.thresholdUnits; // default 500
  const cliff = params.predictedBill.cliffImpact;

  // 1. Approaching 500-unit subsidy cliff (between 85% and 100% of threshold)
  if (params.actualConsumedKwh >= threshold * 0.85 && params.actualConsumedKwh <= threshold) {
    const remaining = Math.max(0, Math.round((threshold - params.actualConsumedKwh) * 100) / 100);
    alerts.push({
      type: 'THRESHOLD_APPROACHING',
      severity: 'HIGH',
      title: `Approaching ${threshold}-Unit Subsidy Threshold`,
      description: `You have consumed ${params.actualConsumedKwh.toFixed(1)} kWh (${remaining} kWh remaining before ${threshold} units). ${cliff.explanation}`,
      financialImpactPaise: cliff.cliffJumpPaise,
      metadata: {
        actualConsumedKwh: params.actualConsumedKwh,
        thresholdUnits: threshold,
        remainingToThresholdKwh: remaining,
        cliffJumpPaise: cliff.cliffJumpPaise,
      },
    });
  }

  // 2. Predicted (or actual) consumption exceeding 500 units
  if (params.actualConsumedKwh > threshold || params.predictedTotalKwh > threshold) {
    const isAlreadyCrossed = params.actualConsumedKwh > threshold;
    alerts.push({
      type: 'THRESHOLD_EXCEEDED',
      severity: isAlreadyCrossed ? 'CRITICAL' : 'HIGH',
      title: isAlreadyCrossed
        ? `Crossed ${threshold}-Unit Subsidy Cliff (${params.actualConsumedKwh.toFixed(1)} kWh)`
        : `Projected to Exceed ${threshold} Units (${params.predictedTotalKwh.toFixed(1)} kWh)`,
      description: isAlreadyCrossed
        ? `Current cycle usage has crossed ${threshold} units. Free-unit eligibility dropped by ${cliff.lostSubsidyUnits} units, shifting total estimated bill to ${formatInr(params.predictedBill.totalPaise)}.`
        : `At your current trajectory (${params.predictedTotalKwh.toFixed(1)} kWh projected), this cycle will cross ${threshold} units. ${cliff.explanation}`,
      financialImpactPaise: cliff.cliffJumpPaise,
      metadata: {
        actualConsumedKwh: params.actualConsumedKwh,
        predictedTotalKwh: params.predictedTotalKwh,
        eligibilityBranch: params.predictedBill.eligibilityBranch,
        cliffJumpPaise: cliff.cliffJumpPaise,
        predictedTotalPaise: params.predictedBill.totalPaise,
      },
    });
  }

  // 3. High daily usage (> 10 kWh/day or > 35% above previous cycle daily average)
  const prevDays = params.previousCycleDays || 60;
  const prevDailyAvg =
    params.previousCycleKwh && params.previousCycleKwh > 0 ? params.previousCycleKwh / prevDays : null;
  if (
    params.dailyAverageKwh >= 10 ||
    (prevDailyAvg !== null && params.dailyAverageKwh > prevDailyAvg * 1.35)
  ) {
    alerts.push({
      type: 'HIGH_CONSUMPTION',
      severity: 'MEDIUM',
      title: 'High Daily Electricity Consumption Detected',
      description: prevDailyAvg
        ? `Current daily average (${params.dailyAverageKwh.toFixed(2)} kWh/day) is more than 35% higher than your previous cycle (${prevDailyAvg.toFixed(2)} kWh/day).`
        : `Current daily average is ${params.dailyAverageKwh.toFixed(2)} kWh/day, which exceeds 600 kWh over a standard 60-day bi-monthly cycle.`,
      metadata: {
        dailyAverageKwh: params.dailyAverageKwh,
        previousDailyAvg: prevDailyAvg,
      },
    });
  }

  // 4. Budget threshold crossed
  if (
    params.cycleBudgetPaise &&
    params.cycleBudgetPaise > 0 &&
    params.predictedBill.totalPaise > params.cycleBudgetPaise
  ) {
    const overagePaise = params.predictedBill.totalPaise - params.cycleBudgetPaise;
    alerts.push({
      type: 'BUDGET_EXCEEDED',
      severity: 'HIGH',
      title: 'Bi-Monthly Budget Threshold Exceeded',
      description: `Predicted final bill (${formatInr(params.predictedBill.totalPaise)}) exceeds your configured budget of ${formatInr(params.cycleBudgetPaise)} by ${formatInr(overagePaise)}.`,
      financialImpactPaise: overagePaise,
      metadata: {
        cycleBudgetPaise: params.cycleBudgetPaise,
        predictedTotalPaise: params.predictedBill.totalPaise,
        overagePaise,
      },
    });
  }

  // 5. Unusual consumption / anomaly readings
  if ((params.anomalyCount || 0) > 0) {
    alerts.push({
      type: 'ANOMALY_DETECTED',
      severity: 'HIGH',
      title: 'Unusual Consumption Pattern Recorded',
      description: `Detected ${params.anomalyCount} anomalous telemetry reading(s) in the current bi-monthly cycle that may indicate load spikes or meter irregularity.`,
      metadata: { anomalyCount: params.anomalyCount },
    });
  }

  return alerts;
}

/**
 * Persists new unresolved billing alerts once per cycle window (avoids alert spam on repeated GETs).
 */
export async function syncBillingAlertsToDb(params: {
  userId?: string | null;
  meterId?: string | null;
  cycleStart: Date;
  alerts: EvaluatedBillingAlert[];
}) {
  if (!params.userId || params.alerts.length === 0) return;

  try {
    const existing = await prisma.alert.findMany({
      where: {
        userId: params.userId,
        createdAt: { gte: params.cycleStart },
        status: { in: ['NEW', 'ACKNOWLEDGED', 'INVESTIGATING'] },
        type: {
          in: [
            'THRESHOLD_APPROACHING',
            'THRESHOLD_EXCEEDED',
            'HIGH_CONSUMPTION',
            'BUDGET_EXCEEDED',
            'ANOMALY_DETECTED',
          ],
        },
      },
      select: { type: true },
    });
    const existingTypes = new Set(existing.map((e) => e.type));

    for (const alert of params.alerts) {
      if (existingTypes.has(alert.type as any)) continue;
      await alertsService.createAlert({
        type: alert.type,
        severity: alert.severity,
        title: alert.title,
        description: alert.description,
        userId: params.userId,
        meterId: params.meterId || undefined,
        metadata: alert.metadata,
      });
    }
  } catch {
    // Non-fatal in offline/degraded DB mode
  }
}
