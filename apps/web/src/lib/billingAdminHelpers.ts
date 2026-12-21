import type { TariffSlabConfigDto, TariffVersionDto } from '@/types';

export interface TariffAuditLogItem {
  id: string;
  tariffVersionId: string;
  tariffVersion?: { code?: string | null } | null;
  action: string;
  regulatoryRef?: string | null;
  summary: string;
  createdAt: string;
}

export interface NormalizedBillRecord {
  id: string;
  billingPeriod: string;
  totalUsageKwh: number;
  totalPaise: number;
  totalAmount?: number | null;
  officialPaise?: number | null;
  variancePaise?: number | null;
  tariffVerificationStatus?: 'PENDING_REGULATORY_VERIFICATION' | 'VERIFIED' | string;
  regulatoryOrderRef?: string | null;
  status: string;
}

export function getSlabRateKey(slab: Pick<TariffSlabConfigDto, 'branch' | 'sortOrder'>): string {
  return `${slab.branch}:${slab.sortOrder}`;
}

export function formatRatePaiseToInrString(ratePaise: number): string {
  const safePaise = Number.isFinite(ratePaise) && ratePaise >= 0 ? ratePaise : 0;
  return (safePaise / 100).toFixed(2);
}

export function buildRateTextMap(slabs: TariffSlabConfigDto[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const slab of slabs) {
    map[getSlabRateKey(slab)] = formatRatePaiseToInrString(slab.ratePaise);
  }
  return map;
}

export interface ParsedInrRateResult {
  acceptText: boolean;
  hasValidNumber: boolean;
  ratePaise: number;
  isFreeSlab: boolean;
}

/**
 * Parses a raw decimal INR/unit string entered by the user while typing.
 * Allows intermediate decimal states like "", "4.", and ".5" without snapping back,
 * and computes `isFreeSlab` strictly from integer `ratePaise === 0`.
 */
export function parseInrRateInput(rawText: string): ParsedInrRateResult {
  if (rawText === '') {
    return { acceptText: true, hasValidNumber: false, ratePaise: 0, isFreeSlab: true };
  }

  // Allow non-negative decimal numbers with optional leading/trailing dot while typing
  if (!/^\d*\.?\d*$/.test(rawText)) {
    return { acceptText: false, hasValidNumber: false, ratePaise: 0, isFreeSlab: false };
  }

  // Bare "." is valid intermediate text while typing ".50", not yet a number
  if (rawText === '.') {
    return { acceptText: true, hasValidNumber: false, ratePaise: 0, isFreeSlab: true };
  }

  const parsed = Number(rawText);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { acceptText: false, hasValidNumber: false, ratePaise: 0, isFreeSlab: false };
  }

  const ratePaise = Math.round(parsed * 100);
  return {
    acceptText: true,
    hasValidNumber: true,
    ratePaise,
    isFreeSlab: ratePaise === 0,
  };
}

/**
 * Builds the approval request body while preserving existing `VERIFIED` status
 * on drafts when the inline regulatory-order input box is left empty.
 */
export function resolveApprovalPayload(
  version: Pick<TariffVersionDto, 'regulatoryOrderRef' | 'verificationStatus'>,
  inlineOrderRef?: string
): {
  regulatoryOrderRef?: string;
  verificationStatus: 'VERIFIED' | 'PENDING_REGULATORY_VERIFICATION';
} {
  const trimmedInline = inlineOrderRef?.trim() || '';
  const trimmedExisting = version.regulatoryOrderRef?.trim() || '';
  const resolvedOrderRef = trimmedInline || trimmedExisting || undefined;
  const verificationStatus: 'VERIFIED' | 'PENDING_REGULATORY_VERIFICATION' =
    trimmedInline || version.verificationStatus === 'VERIFIED'
      ? 'VERIFIED'
      : 'PENDING_REGULATORY_VERIFICATION';

  return {
    regulatoryOrderRef: resolvedOrderRef,
    verificationStatus,
  };
}

export interface SupabaseReconcilePayload {
  deviceId: string;
  cycleStart: string;
  cycleEnd: string;
  units: number;
  officialBillAmountInr: number;
  notes?: string;
}

export function buildSupabaseReconcilePayload(params: {
  selectedDeviceId: string;
  cycleStart: string;
  cycleEnd: string;
  units: number;
  officialBillAmountInr: number;
  notes?: string;
}): SupabaseReconcilePayload {
  const trimmedNotes = params.notes?.trim();
  return {
    deviceId: params.selectedDeviceId,
    cycleStart: params.cycleStart,
    cycleEnd: params.cycleEnd,
    units: Math.max(0, Math.round(params.units * 1000) / 1000),
    officialBillAmountInr: Math.max(0, Math.round(params.officialBillAmountInr * 100) / 100),
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  };
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeSlab(raw: Record<string, unknown>): TariffSlabConfigDto {
  const branchRaw = asString(raw.branch ?? raw.bracket_type, 'LOW_UPTO_500');
  const branch: 'LOW_UPTO_500' | 'HIGH_ABOVE_500' =
    branchRaw === 'HIGH_ABOVE_500' ? 'HIGH_ABOVE_500' : 'LOW_UPTO_500';
  const ratePaise = Math.round(asNumber(raw.ratePaise ?? raw.rate_paise, 0));
  const toUnitRaw = raw.toUnit ?? raw.to_unit;
  return {
    branch,
    fromUnit: asNumber(raw.fromUnit ?? raw.from_unit, 0),
    toUnit: toUnitRaw === null || toUnitRaw === undefined ? null : asNumber(toUnitRaw, 0),
    ratePaise,
    isFreeSlab:
      typeof raw.isFreeSlab === 'boolean'
        ? raw.isFreeSlab
        : typeof raw.is_free_slab === 'boolean'
          ? raw.is_free_slab
          : ratePaise === 0,
    sortOrder: Math.round(asNumber(raw.sortOrder ?? raw.slab_order, 1)),
  };
}

export function normalizeTariffVersionRow(raw: Record<string, unknown>): TariffVersionDto {
  const rawSlabs = Array.isArray(raw.slabs)
    ? raw.slabs
    : Array.isArray(raw.tariff_slabs)
      ? raw.tariff_slabs
      : [];
  const slabs = rawSlabs
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map(normalizeSlab)
    .sort((a, b) => a.branch.localeCompare(b.branch) || a.sortOrder - b.sortOrder);

  const statusRaw = asString(raw.status, 'DRAFT').toUpperCase();
  const status: TariffVersionDto['status'] =
    statusRaw === 'APPROVED' || statusRaw === 'SUPERSEDED' || statusRaw === 'ARCHIVED'
      ? statusRaw
      : 'DRAFT';

  const verRaw = asString(
    raw.verificationStatus ?? raw.verification_status,
    'PENDING_REGULATORY_VERIFICATION'
  ).toUpperCase();
  const verificationStatus: TariffVersionDto['verificationStatus'] =
    verRaw === 'VERIFIED' || verRaw === 'SUPERSEDED'
      ? verRaw
      : 'PENDING_REGULATORY_VERIFICATION';

  const hasLowFreeField = raw.lowBranchFreeUnits !== undefined || raw.low_branch_free_units !== undefined;
  const hasHighFreeField = raw.highBranchFreeUnits !== undefined || raw.high_branch_free_units !== undefined;
  const lowFreeSlab = slabs.find((s) => s.branch === 'LOW_UPTO_500' && s.isFreeSlab);
  const highFreeSlab = slabs.find((s) => s.branch === 'HIGH_ABOVE_500' && s.isFreeSlab);

  return {
    id: asString(raw.id),
    code: asString(raw.code),
    name: asString(raw.name, `${asString(raw.category, 'LT-IA')} Domestic Schedule`),
    state: asString(raw.state, 'Tamil Nadu'),
    discom: asString(raw.discom, 'TNPDCL'),
    consumerCategory: asString(raw.consumerCategory ?? raw.category, 'LT-IA Domestic'),
    billingFrequency: asString(raw.billingFrequency ?? raw.billing_frequency, 'BI_MONTHLY'),
    currency: 'INR',
    versionNumber: Math.round(asNumber(raw.versionNumber ?? raw.version_number, 1)),
    status,
    verificationStatus,
    regulatoryOrderRef: asNullableString(raw.regulatoryOrderRef ?? raw.regulatory_order_ref),
    notes: asNullableString(raw.notes),
    effectiveFrom: asString(raw.effectiveFrom ?? raw.effective_from, new Date().toISOString()),
    effectiveTo: asNullableString(raw.effectiveTo ?? raw.effective_to),
    fixedChargePaise: Math.round(asNumber(raw.fixedChargePaise ?? raw.fixed_charge_paise, 0)),
    taxRateBps: Math.round(asNumber(raw.taxRateBps ?? raw.tax_rate_bps, 0)),
    lowBranchMaxUnits: Math.round(asNumber(raw.lowBranchMaxUnits ?? raw.low_branch_max_units, 500)),
    lowBranchFreeUnits: hasLowFreeField
      ? Math.round(asNumber(raw.lowBranchFreeUnits ?? raw.low_branch_free_units, 200))
      : (lowFreeSlab?.toUnit ?? 200),
    highBranchFreeUnits: hasHighFreeField
      ? Math.round(asNumber(raw.highBranchFreeUnits ?? raw.high_branch_free_units, 100))
      : (highFreeSlab?.toUnit ?? 100),
    slabs,
    approvedBy: asNullableString(raw.approvedBy ?? raw.approved_by),
    approvedAt: asNullableString(raw.approvedAt ?? raw.approved_at),
  };
}

export function normalizeSupabaseTariffsResponse(payload: unknown): {
  versions: TariffVersionDto[];
  auditLogs: TariffAuditLogItem[];
} {
  if (!payload || typeof payload !== 'object') {
    return { versions: [], auditLogs: [] };
  }
  const obj = payload as Record<string, unknown>;
  const rawVersions = Array.isArray(obj.versions)
    ? obj.versions
    : Array.isArray(obj.tariffVersions)
      ? obj.tariffVersions
      : Array.isArray(obj.tariff_versions)
        ? obj.tariff_versions
        : [];
  const rawLogs = Array.isArray(obj.auditLogs)
    ? obj.auditLogs
    : Array.isArray(obj.audit_logs)
      ? obj.audit_logs
      : Array.isArray(obj.tariff_audit_logs)
        ? obj.tariff_audit_logs
        : [];

  const versions = rawVersions
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
    .map(normalizeTariffVersionRow);

  const codeById = new Map(versions.map((v) => [v.id, v.code]));

  const auditLogs: TariffAuditLogItem[] = rawLogs
    .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
    .map((l) => {
      const tariffVersionId = asString(l.tariffVersionId ?? l.tariff_version_id);
      const tvObj =
        l.tariffVersion && typeof l.tariffVersion === 'object'
          ? (l.tariffVersion as Record<string, unknown>)
          : null;
      const code = asNullableString(tvObj?.code) ?? codeById.get(tariffVersionId) ?? null;
      return {
        id: asString(l.id),
        tariffVersionId,
        tariffVersion: code ? { code } : null,
        action: asString(l.action),
        regulatoryRef: asNullableString(l.regulatoryRef ?? l.regulatory_ref),
        summary: asString(l.summary ?? l.notes, `${asString(l.action)} (${asString(l.actorRole ?? l.actor_role, 'ADMIN')})`),
        createdAt: asString(l.createdAt ?? l.created_at, new Date().toISOString()),
      };
    });

  return { versions, auditLogs };
}

export function normalizeSupabaseBillRow(raw: Record<string, unknown>): NormalizedBillRecord {
  const computedPaise = Math.round(asNumber(raw.computed_paise ?? raw.totalPaise, 0));
  const officialPaiseRaw = raw.official_bill_paise ?? raw.officialPaise;
  const officialPaise =
    officialPaiseRaw !== null && officialPaiseRaw !== undefined
      ? Math.round(asNumber(officialPaiseRaw, 0))
      : null;
  const variancePaiseRaw = raw.variance_paise ?? raw.variancePaise;
  const variancePaise =
    variancePaiseRaw !== null && variancePaiseRaw !== undefined
      ? Math.round(asNumber(variancePaiseRaw, 0))
      : null;
  const displayPaise = officialPaise ?? computedPaise;

  return {
    id: asString(raw.id),
    billingPeriod: asString(
      raw.cycle_start ?? raw.billingPeriod,
      new Date().toISOString()
    ),
    totalUsageKwh: asNumber(raw.actual_units_kwh ?? raw.totalUsageKwh, 0),
    totalPaise: displayPaise,
    officialPaise,
    variancePaise,
    tariffVerificationStatus: asString(
      raw.tariff_verification_status ?? raw.tariffVerificationStatus,
      'PENDING_REGULATORY_VERIFICATION'
    ),
    regulatoryOrderRef: asNullableString(raw.regulatory_order_ref ?? raw.regulatoryOrderRef),
    status: asString(raw.status, 'PROVISIONAL'),
  };
}
