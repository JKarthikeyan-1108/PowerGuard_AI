import { EBillPredictionDto, TariffCalculationDto, TariffSlabConfigDto } from '@/types';

export function formatInrFromPaise(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.round(paise) / 100);
}

export function formatInr(rupees: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export const INITIAL_TNPDCL_SLABS: TariffSlabConfigDto[] = [
  { branch: 'LOW_UPTO_500', fromUnit: 0, toUnit: 200, ratePaise: 0, isFreeSlab: true, sortOrder: 1 },
  { branch: 'LOW_UPTO_500', fromUnit: 201, toUnit: 400, ratePaise: 470, isFreeSlab: false, sortOrder: 2 },
  { branch: 'LOW_UPTO_500', fromUnit: 401, toUnit: 500, ratePaise: 630, isFreeSlab: false, sortOrder: 3 },
  { branch: 'HIGH_ABOVE_500', fromUnit: 0, toUnit: 100, ratePaise: 0, isFreeSlab: true, sortOrder: 1 },
  { branch: 'HIGH_ABOVE_500', fromUnit: 101, toUnit: 400, ratePaise: 470, isFreeSlab: false, sortOrder: 2 },
  { branch: 'HIGH_ABOVE_500', fromUnit: 401, toUnit: 500, ratePaise: 630, isFreeSlab: false, sortOrder: 3 },
  { branch: 'HIGH_ABOVE_500', fromUnit: 501, toUnit: 600, ratePaise: 840, isFreeSlab: false, sortOrder: 4 },
  { branch: 'HIGH_ABOVE_500', fromUnit: 601, toUnit: 800, ratePaise: 945, isFreeSlab: false, sortOrder: 5 },
  { branch: 'HIGH_ABOVE_500', fromUnit: 801, toUnit: 1000, ratePaise: 1050, isFreeSlab: false, sortOrder: 6 },
  { branch: 'HIGH_ABOVE_500', fromUnit: 1001, toUnit: null, ratePaise: 1155, isFreeSlab: false, sortOrder: 7 },
];

export function calculateLocalTnpdclPreview(totalUnitsKwh: number): TariffCalculationDto {
  // Guard non-finite / non-positive inputs so invalid readings clamp deterministically to 0 units.
  const isValidPositive = Number.isFinite(totalUnitsKwh) && totalUnitsKwh > 0;
  const safeUnits = isValidPositive ? Math.round(totalUnitsKwh * 1000) / 1000 : 0;
  const totalMilli = Math.round(safeUnits * 1000);
  const branch: 'LOW_UPTO_500' | 'HIGH_ABOVE_500' =
    safeUnits <= 500 ? 'LOW_UPTO_500' : 'HIGH_ABOVE_500';
  const freeAllowance = branch === 'LOW_UPTO_500' ? 200 : 100;
  const branchSlabs = INITIAL_TNPDCL_SLABS.filter((s) => s.branch === branch);

  let energyChargesPaise = 0;
  const slabs = branchSlabs.map((slab) => {
    const lowerMilli = (slab.fromUnit <= 0 ? 0 : slab.fromUnit - 1) * 1000;
    const upperMilli = slab.toUnit !== null ? slab.toUnit * 1000 : Number.POSITIVE_INFINITY;
    const consumedMilli = Math.max(0, Math.min(totalMilli, upperMilli) - lowerMilli);
    const chargePaise = slab.isFreeSlab
      ? 0
      : Math.round((consumedMilli * slab.ratePaise) / 1000);
    energyChargesPaise += chargePaise;
    return {
      branch,
      fromUnit: slab.fromUnit,
      toUnit: slab.toUnit,
      label: slab.toUnit === null ? `Above ${slab.fromUnit - 1}` : `${slab.fromUnit}–${slab.toUnit}`,
      consumedUnits: consumedMilli / 1000,
      ratePaise: slab.ratePaise,
      rateInr: slab.ratePaise / 100,
      chargePaise,
      chargeInr: chargePaise / 100,
      isFreeSlab: slab.isFreeSlab,
    };
  });

  return {
    currency: 'INR',
    consumerCategory: 'LT-IA Domestic',
    billingFrequency: 'BI_MONTHLY',
    rawInputUnitsKwh: Number.isFinite(totalUnitsKwh) ? totalUnitsKwh : 0,
    billedUnitsKwh: safeUnits,
    unitRoundingMode: 'EXACT_DECIMAL',
    eligibilityBranch: branch,
    eligibilityLabel:
      branch === 'LOW_UPTO_500'
        ? '<= 500 units (200 free units)'
        : '> 500 units (100 free units)',
    freeUnitsAllowance: freeAllowance,
    freeUnitsConsumed: Math.min(safeUnits, freeAllowance),
    slabs,
    energyChargesPaise,
    energyChargesInr: energyChargesPaise / 100,
    fixedChargesPaise: 0,
    fixedChargesInr: 0,
    taxRateBps: 0,
    taxChargesPaise: 0,
    taxChargesInr: 0,
    totalPaise: energyChargesPaise,
    totalInr: energyChargesPaise / 100,
    tariffVersion: {
      id: 'default-tnpdcl-lt-ia-2026-v1',
      code: 'TNPDCL-LT-IA-2026-V1',
      name: 'TNPDCL LT-IA Domestic Bi-Monthly (2026 Initial Schedule)',
      versionNumber: 1,
      status: 'APPROVED',
      verificationStatus: 'PENDING_REGULATORY_VERIFICATION',
      regulatoryOrderRef: 'PENDING_TNERC_2026_TARIFF_AND_SUBSIDY_ORDER_VERIFICATION',
      effectiveFrom: '2026-01-01T00:00:00.000Z',
    },
    cliffImpact: {
      thresholdUnits: 500,
      atThresholdTotalPaise: 157000,
      aboveThresholdFirstUnitTotalPaise: 204840,
      cliffJumpPaise: 47840,
      cliffJumpInr: 478.4,
      lostSubsidyUnits: 100,
      explanation:
        'Crossing 500 units switches subsidy eligibility from 200 free units to 100 free units (-100 free units), increasing the bill from ₹1,570.00 (500 units) to ₹2,048.40 (501 units), a cliff jump of ₹478.40.',
    },
  };
}

export function buildDemoEBillPrediction(accountNumber = 'TN-DEMO-001'): EBillPredictionDto {
  const currentEstimate = calculateLocalTnpdclPreview(365);
  const predictedBill = calculateLocalTnpdclPreview(540);
  return {
    consumerId: 'demo-consumer-tn',
    accountNumber,
    tariffCategory: 'LT-IA Domestic',
    cycle: {
      start: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - (new Date().getUTCMonth() % 2), 1)).toISOString(),
      end: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - (new Date().getUTCMonth() % 2) + 2, 1)).toISOString(),
      label: 'Current Bi-Monthly Cycle (Demo Preview)',
      totalDays: 61,
      elapsedDays: 41,
      remainingDays: 20,
    },
    telemetry: {
      authoritativeProvenance: 'SIMULATED',
      consumedKwh: 365,
      liveKwh: 0,
      simulatedKwh: 365,
      cachedKwh: 0,
      mixedProvenanceDetected: false,
      dailyAverageKwh: 8.9,
      quality: {
        duplicateCount: 0,
        outOfOrderCount: 0,
        missingGapCount: 0,
        implicitResetCount: 0,
        explicitResetCount: 0,
        meterReplacementCount: 0,
        warnings: ['Demo preview using simulated cycle readings (no live PZEM-004T DB connection).'],
      },
    },
    currentEstimate,
    previousCycle: {
      billId: 'demo-prev-bill',
      billingPeriod: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
      usageKwh: 470,
      totalInr: 1381.0,
      totalPaise: 138100,
      reconciledActualInr: 1381.0,
      usageDeltaKwh: 70,
      amountDeltaInr: predictedBill.totalInr - 1381.0,
    },
    cycleBudgetInr: 2000,
    cycleBudgetPaise: 200000,
    prediction: {
      predictedRemainingKwh: 175,
      predictedTotalKwh: 540,
      dailyAverageKwh: 8.9,
      projectedDailyKwh: 8.75,
      likelyToExceed500: true,
      unitsTo500Threshold: 135,
      modelUsed: 'DemoSimulatedPreview-v1.0',
      uncertaintyRangeKwh: null,
      evaluationMetrics: {
        uncertainty_range_supported: false,
        validation_note: 'Demo preview data — uncertainty range omitted without validated multi-cycle telemetry.',
      },
      predictedBill,
    },
    alerts: [
      {
        type: 'THRESHOLD_EXCEEDED',
        severity: 'HIGH',
        title: 'Projected to Exceed 500 Units (540.0 kWh)',
        description:
          'At your current trajectory (540.0 kWh projected), this cycle will cross 500 units. ' +
          currentEstimate.cliffImpact.explanation,
        financialImpactPaise: 47840,
      },
      {
        type: 'BUDGET_EXCEEDED',
        severity: 'HIGH',
        title: 'Bi-Monthly Budget Threshold Exceeded',
        description: `Predicted final bill (${formatInrFromPaise(predictedBill.totalPaise)}) exceeds your ₹2,000.00 budget by ${formatInrFromPaise(predictedBill.totalPaise - 200000)}.`,
        financialImpactPaise: predictedBill.totalPaise - 200000,
      },
    ],
  };
}
