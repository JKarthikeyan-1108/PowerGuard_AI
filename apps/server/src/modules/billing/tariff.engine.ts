export type TariffEligibilityBranch = 'LOW_UPTO_500' | 'HIGH_ABOVE_500';
export type UnitRoundingMode = 'EXACT_DECIMAL' | 'FLOOR_UNIT' | 'CEIL_UNIT' | 'NEAREST_UNIT';

export interface TariffSlabConfig {
  branch: TariffEligibilityBranch;
  fromUnit: number;
  toUnit: number | null;
  ratePaise: number;
  isFreeSlab: boolean;
  sortOrder: number;
}

export interface TariffVersionConfig {
  id: string;
  code: string;
  name: string;
  state: string;
  discom: string;
  consumerCategory: string;
  billingFrequency: string;
  currency: 'INR';
  versionNumber: number;
  status: string;
  verificationStatus: 'PENDING_REGULATORY_VERIFICATION' | 'VERIFIED' | 'SUPERSEDED';
  regulatoryOrderRef?: string | null;
  notes?: string | null;
  effectiveFrom: string | Date;
  effectiveTo?: string | Date | null;
  fixedChargePaise: number;
  taxRateBps: number;
  lowBranchMaxUnits: number;
  lowBranchFreeUnits: number;
  highBranchFreeUnits: number;
  slabs: TariffSlabConfig[];
}

export interface TariffCalculationInput {
  totalUnitsKwh: number;
  consumerCategory?: string;
  tariffConfig?: TariffVersionConfig;
  billingPeriodStart?: Date | string;
  billingPeriodEnd?: Date | string;
  unitRoundingMode?: UnitRoundingMode;
}

export interface CalculatedSlabLine {
  branch: TariffEligibilityBranch;
  fromUnit: number;
  toUnit: number | null;
  label: string;
  consumedUnits: number;
  ratePaise: number;
  rateInr: number;
  chargePaise: number;
  chargeInr: number;
  isFreeSlab: boolean;
}

export interface ThresholdCliffImpact {
  thresholdUnits: number;
  atThresholdTotalPaise: number;
  aboveThresholdFirstUnitTotalPaise: number;
  cliffJumpPaise: number;
  cliffJumpInr: number;
  lostSubsidyUnits: number;
  explanation: string;
}

export interface TariffCalculationResult {
  currency: 'INR';
  consumerCategory: string;
  billingFrequency: string;
  rawInputUnitsKwh: number;
  billedUnitsKwh: number;
  unitRoundingMode: UnitRoundingMode;
  eligibilityBranch: TariffEligibilityBranch;
  eligibilityLabel: string;
  freeUnitsAllowance: number;
  freeUnitsConsumed: number;
  slabs: CalculatedSlabLine[];
  energyChargesPaise: number;
  energyChargesInr: number;
  fixedChargesPaise: number;
  fixedChargesInr: number;
  taxRateBps: number;
  taxChargesPaise: number;
  taxChargesInr: number;
  totalPaise: number;
  totalInr: number;
  tariffVersion: {
    id: string;
    code: string;
    name: string;
    versionNumber: number;
    status: string;
    verificationStatus: string;
    regulatoryOrderRef: string | null;
    effectiveFrom: string;
  };
  cliffImpact: ThresholdCliffImpact;
}

/**
 * Initial configurable TNPDCL LT-IA Domestic schedule (2026 baseline).
 * Marked PENDING_REGULATORY_VERIFICATION until an admin attaches verified
 * TNERC tariff & subsidy order references before production billing activation.
 */
export const DEFAULT_TNPDCL_LT_IA_2026_CONFIG: TariffVersionConfig = {
  id: 'default-tnpdcl-lt-ia-2026-v1',
  code: 'TNPDCL-LT-IA-2026-V1',
  name: 'TNPDCL LT-IA Domestic Bi-Monthly (2026 Initial Schedule)',
  state: 'Tamil Nadu',
  discom: 'TNPDCL',
  consumerCategory: 'LT-IA Domestic',
  billingFrequency: 'BI_MONTHLY',
  currency: 'INR',
  versionNumber: 1,
  status: 'APPROVED',
  verificationStatus: 'PENDING_REGULATORY_VERIFICATION',
  regulatoryOrderRef: 'PENDING_TNERC_2026_TARIFF_AND_SUBSIDY_ORDER_VERIFICATION',
  notes:
    'Initial configurable consumer-payable LT-IA domestic bi-monthly schedule. Verify latest TNERC tariff order, Tamil Nadu Government subsidy order, fixed charges, and electricity duty rules before official billing.',
  effectiveFrom: '2026-01-01T00:00:00.000Z',
  effectiveTo: null,
  fixedChargePaise: 0,
  taxRateBps: 0,
  lowBranchMaxUnits: 500,
  lowBranchFreeUnits: 200,
  highBranchFreeUnits: 100,
  slabs: [
    // Branch 1: Total consumption <= 500 units (200 free units)
    { branch: 'LOW_UPTO_500', fromUnit: 0, toUnit: 200, ratePaise: 0, isFreeSlab: true, sortOrder: 1 },
    { branch: 'LOW_UPTO_500', fromUnit: 201, toUnit: 400, ratePaise: 470, isFreeSlab: false, sortOrder: 2 },
    { branch: 'LOW_UPTO_500', fromUnit: 401, toUnit: 500, ratePaise: 630, isFreeSlab: false, sortOrder: 3 },

    // Branch 2: Total consumption > 500 units (100 free units)
    { branch: 'HIGH_ABOVE_500', fromUnit: 0, toUnit: 100, ratePaise: 0, isFreeSlab: true, sortOrder: 1 },
    { branch: 'HIGH_ABOVE_500', fromUnit: 101, toUnit: 400, ratePaise: 470, isFreeSlab: false, sortOrder: 2 },
    { branch: 'HIGH_ABOVE_500', fromUnit: 401, toUnit: 500, ratePaise: 630, isFreeSlab: false, sortOrder: 3 },
    { branch: 'HIGH_ABOVE_500', fromUnit: 501, toUnit: 600, ratePaise: 840, isFreeSlab: false, sortOrder: 4 },
    { branch: 'HIGH_ABOVE_500', fromUnit: 601, toUnit: 800, ratePaise: 945, isFreeSlab: false, sortOrder: 5 },
    { branch: 'HIGH_ABOVE_500', fromUnit: 801, toUnit: 1000, ratePaise: 1050, isFreeSlab: false, sortOrder: 6 },
    { branch: 'HIGH_ABOVE_500', fromUnit: 1001, toUnit: null, ratePaise: 1155, isFreeSlab: false, sortOrder: 7 },
  ],
};

export function paiseToInr(paise: number): number {
  if (!Number.isFinite(paise)) {
    throw new Error(`Invalid paise value: ${paise}`);
  }
  const rounded = Math.round(paise) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function inrToPaise(inr: number): number {
  if (!Number.isFinite(inr)) {
    throw new Error(`Invalid INR value: ${inr}`);
  }
  const rounded = Math.round(inr * 100);
  return rounded === 0 ? 0 : rounded;
}

export function formatInr(paise: number): string {
  const rupees = paiseToInr(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

function normalizeBilledUnits(rawUnits: number, mode: UnitRoundingMode): number {
  if (!Number.isFinite(rawUnits) || rawUnits < 0) {
    throw new Error(`Invalid consumption units: ${rawUnits}`);
  }
  let normalized: number;
  switch (mode) {
    case 'FLOOR_UNIT':
      normalized = Math.floor(rawUnits);
      break;
    case 'CEIL_UNIT':
      normalized = Math.ceil(rawUnits);
      break;
    case 'NEAREST_UNIT':
      normalized = Math.round(rawUnits);
      break;
    case 'EXACT_DECIMAL':
    default:
      // Normalize to exact milli-kWh (3 decimal places) to avoid floating-point noise
      normalized = Math.round(rawUnits * 1000) / 1000;
      break;
  }
  if (!Number.isFinite(normalized) || !Number.isSafeInteger(Math.round(normalized * 1000))) {
    throw new Error(`Consumption units exceed safe calculation range: ${rawUnits}`);
  }
  return normalized === 0 ? 0 : normalized;
}

function computeSlabCharges(
  billedUnitsKwh: number,
  branch: TariffEligibilityBranch,
  slabs: TariffSlabConfig[]
): { lines: CalculatedSlabLine[]; energyChargesPaise: number } {
  const branchSlabs = slabs
    .filter((s) => s.branch === branch)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.fromUnit - b.fromUnit);

  if (branchSlabs.length === 0) {
    throw new Error(`No tariff slabs configured for branch ${branch}`);
  }

  // Exact integer arithmetic in milli-kWh (1 unit = 1000 milli-units)
  const totalMilli = Math.round(billedUnitsKwh * 1000);
  const lines: CalculatedSlabLine[] = [];
  let energyChargesPaise = 0;

  for (const slab of branchSlabs) {
    const lowerBound = slab.fromUnit <= 0 ? 0 : slab.fromUnit - 1;
    const lowerMilli = lowerBound * 1000;
    const upperMilli = slab.toUnit !== null && slab.toUnit !== undefined ? slab.toUnit * 1000 : Number.POSITIVE_INFINITY;

    const unitsInSlabMilli = Math.max(0, Math.min(totalMilli, upperMilli) - lowerMilli);
    const consumedUnits = unitsInSlabMilli / 1000;

    // Integer-scaled product divided by 1000 with half-up rounding to nearest paise
    const rawScaled = BigInt(unitsInSlabMilli) * BigInt(slab.ratePaise);
    const chargePaise = slab.isFreeSlab ? 0 : Number((rawScaled + 500n) / 1000n);

    energyChargesPaise += chargePaise;

    lines.push({
      branch,
      fromUnit: slab.fromUnit,
      toUnit: slab.toUnit,
      label: slab.toUnit === null ? `Above ${slab.fromUnit - 1}` : `${slab.fromUnit}–${slab.toUnit}`,
      consumedUnits,
      ratePaise: slab.ratePaise,
      rateInr: paiseToInr(slab.ratePaise),
      chargePaise,
      chargeInr: paiseToInr(chargePaise),
      isFreeSlab: slab.isFreeSlab,
    });
  }

  return { lines, energyChargesPaise };
}

function computeCliffImpact(config: TariffVersionConfig): ThresholdCliffImpact {
  const maxLow = config.lowBranchMaxUnits;
  const lowResult = computeSlabCharges(maxLow, 'LOW_UPTO_500', config.slabs);
  const highFirstUnit = maxLow + 1;
  const highResult = computeSlabCharges(highFirstUnit, 'HIGH_ABOVE_500', config.slabs);

  const lowTax = Math.round(((lowResult.energyChargesPaise + config.fixedChargePaise) * config.taxRateBps) / 10000);
  const highTax = Math.round(((highResult.energyChargesPaise + config.fixedChargePaise) * config.taxRateBps) / 10000);

  const atThresholdTotalPaise = lowResult.energyChargesPaise + config.fixedChargePaise + lowTax;
  const aboveThresholdFirstUnitTotalPaise = highResult.energyChargesPaise + config.fixedChargePaise + highTax;
  const cliffJumpPaise = aboveThresholdFirstUnitTotalPaise - atThresholdTotalPaise;
  const lostSubsidyUnits = Math.max(0, config.lowBranchFreeUnits - config.highBranchFreeUnits);

  return {
    thresholdUnits: maxLow,
    atThresholdTotalPaise,
    aboveThresholdFirstUnitTotalPaise,
    cliffJumpPaise,
    cliffJumpInr: paiseToInr(cliffJumpPaise),
    lostSubsidyUnits,
    explanation: `Crossing ${maxLow} units switches subsidy eligibility from ${config.lowBranchFreeUnits} free units to ${config.highBranchFreeUnits} free units (-${lostSubsidyUnits} free units), increasing the bill from ${formatInr(atThresholdTotalPaise)} (${maxLow} units) to ${formatInr(aboveThresholdFirstUnitTotalPaise)} (${highFirstUnit} units), a cliff jump of ${formatInr(cliffJumpPaise)}.`,
  };
}

/**
 * Validates that slab definitions cover contiguous non-overlapping ranges for both branches.
 */
export function validateTariffConfig(config: TariffVersionConfig): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(config.lowBranchMaxUnits) || config.lowBranchMaxUnits <= 0) {
    errors.push('lowBranchMaxUnits must be positive');
  }
  if (
    !Number.isFinite(config.lowBranchFreeUnits) ||
    !Number.isFinite(config.highBranchFreeUnits) ||
    config.lowBranchFreeUnits < 0 ||
    config.highBranchFreeUnits < 0
  ) {
    errors.push('Free unit allowances cannot be negative');
  }
  if (
    !Number.isFinite(config.fixedChargePaise) ||
    !Number.isFinite(config.taxRateBps) ||
    config.fixedChargePaise < 0 ||
    config.taxRateBps < 0
  ) {
    errors.push('Fixed charges and tax rate basis points cannot be negative');
  }

  for (const branch of ['LOW_UPTO_500', 'HIGH_ABOVE_500'] as TariffEligibilityBranch[]) {
    const branchSlabs = config.slabs
      .filter((s) => s.branch === branch)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.fromUnit - b.fromUnit);

    if (branchSlabs.length === 0) {
      errors.push(`Branch ${branch} must have at least one slab rule`);
      continue;
    }

    if (branchSlabs[0].fromUnit !== 0) {
      errors.push(`Branch ${branch} first slab must start at 0`);
    }

    for (let i = 0; i < branchSlabs.length; i++) {
      const current = branchSlabs[i];
      if (current.ratePaise < 0) {
        errors.push(`Branch ${branch} slab ${i + 1} has negative ratePaise`);
      }
      if (current.toUnit !== null && current.toUnit < current.fromUnit) {
        errors.push(`Branch ${branch} slab ${i + 1} has toUnit < fromUnit`);
      }
      if (i > 0) {
        const prev = branchSlabs[i - 1];
        if (prev.toUnit === null) {
          errors.push(`Branch ${branch} has slab rules after an open-ended slab`);
        } else if (current.fromUnit !== prev.toUnit + 1) {
          errors.push(
            `Branch ${branch} slab gap/overlap between ${prev.toUnit} and ${current.fromUnit}`
          );
        }
      }
    }
  }
  return errors;
}

/**
 * Deterministic TNPDCL LT-IA Domestic tariff calculation service.
 * Selects eligibility branch based on total cycle consumption BEFORE calculating slab charges.
 * All monetary outputs are computed in exact integer paise.
 */
export function calculateTnDomesticTariff(input: TariffCalculationInput): TariffCalculationResult {
  if (!Number.isFinite(input.totalUnitsKwh) || input.totalUnitsKwh < 0) {
    throw new Error(`Invalid consumption units: ${input.totalUnitsKwh}`);
  }
  const config = input.tariffConfig || DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
  const roundingMode: UnitRoundingMode = input.unitRoundingMode || 'EXACT_DECIMAL';
  const billedUnitsKwh = normalizeBilledUnits(input.totalUnitsKwh, roundingMode);

  // Branch selection strictly before slab charges using total cycle consumption
  const eligibilityBranch: TariffEligibilityBranch =
    billedUnitsKwh <= config.lowBranchMaxUnits ? 'LOW_UPTO_500' : 'HIGH_ABOVE_500';

  const freeUnitsAllowance =
    eligibilityBranch === 'LOW_UPTO_500' ? config.lowBranchFreeUnits : config.highBranchFreeUnits;
  const freeUnitsConsumed = Math.min(billedUnitsKwh, freeUnitsAllowance);

  const { lines, energyChargesPaise } = computeSlabCharges(billedUnitsKwh, eligibilityBranch, config.slabs);

  const fixedChargesPaise = config.fixedChargePaise;
  const taxChargesPaise = Math.round(((energyChargesPaise + fixedChargesPaise) * config.taxRateBps) / 10000);
  const totalPaise = energyChargesPaise + fixedChargesPaise + taxChargesPaise;

  const eligibilityLabel =
    eligibilityBranch === 'LOW_UPTO_500'
      ? `<= ${config.lowBranchMaxUnits} units (${config.lowBranchFreeUnits} free units)`
      : `> ${config.lowBranchMaxUnits} units (${config.highBranchFreeUnits} free units)`;

  return {
    currency: 'INR',
    consumerCategory: input.consumerCategory || config.consumerCategory,
    billingFrequency: config.billingFrequency,
    rawInputUnitsKwh: input.totalUnitsKwh,
    billedUnitsKwh,
    unitRoundingMode: roundingMode,
    eligibilityBranch,
    eligibilityLabel,
    freeUnitsAllowance,
    freeUnitsConsumed,
    slabs: lines,
    energyChargesPaise,
    energyChargesInr: paiseToInr(energyChargesPaise),
    fixedChargesPaise,
    fixedChargesInr: paiseToInr(fixedChargesPaise),
    taxRateBps: config.taxRateBps,
    taxChargesPaise,
    taxChargesInr: paiseToInr(taxChargesPaise),
    totalPaise,
    totalInr: paiseToInr(totalPaise),
    tariffVersion: {
      id: config.id,
      code: config.code,
      name: config.name,
      versionNumber: config.versionNumber,
      status: config.status,
      verificationStatus: config.verificationStatus,
      regulatoryOrderRef: config.regulatoryOrderRef ?? null,
      effectiveFrom:
        config.effectiveFrom instanceof Date
          ? config.effectiveFrom.toISOString()
          : config.effectiveFrom,
    },
    cliffImpact: computeCliffImpact(config),
  };
}
