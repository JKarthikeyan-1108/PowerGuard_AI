import { describe, expect, it } from 'vitest';
import {
  buildRateTextMap,
  buildSupabaseReconcilePayload,
  formatRatePaiseToInrString,
  getSlabRateKey,
  normalizeSupabaseBillRow,
  normalizeSupabaseTariffsResponse,
  parseInrRateInput,
  resolveApprovalPayload,
} from '@/lib/billingAdminHelpers';
import { INITIAL_TNPDCL_SLABS } from '@/lib/tnpdclTariff';

describe('Admin Billing Decimal Rates, Approval Status & Supabase Reconciliation Helpers', () => {
  it('supports multi-character decimal slab typing without snapping back and sets isFreeSlab strictly at 0 paise', () => {
    const rateMap = buildRateTextMap(INITIAL_TNPDCL_SLABS);
    expect(rateMap[getSlabRateKey(INITIAL_TNPDCL_SLABS[0])]).toBe('0.00');
    expect(rateMap[getSlabRateKey(INITIAL_TNPDCL_SLABS[1])]).toBe('4.70');

    // Intermediate typing: "", "4.", "4.7", "4.75"
    const cleared = parseInrRateInput('');
    expect(cleared).toEqual({
      acceptText: true,
      hasValidNumber: false,
      ratePaise: 0,
      isFreeSlab: true,
    });

    const trailingDot = parseInrRateInput('4.');
    expect(trailingDot).toEqual({
      acceptText: true,
      hasValidNumber: true,
      ratePaise: 400,
      isFreeSlab: false,
    });

    const partialDecimal = parseInrRateInput('4.7');
    expect(partialDecimal).toEqual({
      acceptText: true,
      hasValidNumber: true,
      ratePaise: 470,
      isFreeSlab: false,
    });

    const finalDecimal = parseInrRateInput('4.75');
    expect(finalDecimal).toEqual({
      acceptText: true,
      hasValidNumber: true,
      ratePaise: 475,
      isFreeSlab: false,
    });
    expect(formatRatePaiseToInrString(finalDecimal.ratePaise)).toBe('4.75');

    // Sub-paisa non-zero float rounds to 0 paise => isFreeSlab must be true
    const subPaisaZero = parseInrRateInput('0.001');
    expect(subPaisaZero.ratePaise).toBe(0);
    expect(subPaisaZero.isFreeSlab).toBe(true);

    // Invalid negative / non-numeric text rejected
    expect(parseInrRateInput('-1').acceptText).toBe(false);
    expect(parseInrRateInput('abc').acceptText).toBe(false);
  });

  it('preserves VERIFIED status on draft approval when inline order input is empty', () => {
    const verifiedDraft = {
      regulatoryOrderRef: 'TNERC-2026-ORDER-12',
      verificationStatus: 'VERIFIED' as const,
    };
    expect(resolveApprovalPayload(verifiedDraft, '')).toEqual({
      regulatoryOrderRef: 'TNERC-2026-ORDER-12',
      verificationStatus: 'VERIFIED',
    });

    const pendingDraft = {
      regulatoryOrderRef: null,
      verificationStatus: 'PENDING_REGULATORY_VERIFICATION' as const,
    };
    expect(resolveApprovalPayload(pendingDraft, '')).toEqual({
      regulatoryOrderRef: undefined,
      verificationStatus: 'PENDING_REGULATORY_VERIFICATION',
    });

    expect(resolveApprovalPayload(pendingDraft, ' TNERC-ORDER-99 ')).toEqual({
      regulatoryOrderRef: 'TNERC-ORDER-99',
      verificationStatus: 'VERIFIED',
    });
  });

  it('formats Supabase reconciliation payload and normalizes Supabase tariff/bill rows', () => {
    const payload = buildSupabaseReconcilePayload({
      selectedDeviceId: 'dev-uuid-123',
      cycleStart: '2026-11-01T00:00:00.000Z',
      cycleEnd: '2027-01-01T00:00:00.000Z',
      units: 501.25,
      officialBillAmountInr: 2050.5,
      notes: '  Receipt #441  ',
    });

    expect(payload).toEqual({
      deviceId: 'dev-uuid-123',
      cycleStart: '2026-11-01T00:00:00.000Z',
      cycleEnd: '2027-01-01T00:00:00.000Z',
      units: 501.25,
      officialBillAmountInr: 2050.5,
      notes: 'Receipt #441',
    });

    const bill = normalizeSupabaseBillRow({
      id: 'bill-1',
      cycle_start: '2026-11-01T00:00:00.000Z',
      actual_units_kwh: 501,
      computed_paise: 204840,
      official_bill_paise: 205000,
      variance_paise: 160,
      tariff_verification_status: 'PENDING_REGULATORY_VERIFICATION',
      status: 'RECONCILED',
    });
    expect(bill.totalPaise).toBe(205000);
    expect(bill.variancePaise).toBe(160);
    expect(bill.tariffVerificationStatus).toBe('PENDING_REGULATORY_VERIFICATION');

    const tariffs = normalizeSupabaseTariffsResponse({
      tariff_versions: [
        {
          id: 'tv-1',
          code: 'TNPDCL-LT-IA-2026-V1',
          category: 'LT-IA',
          status: 'APPROVED',
          verification_status: 'PENDING_REGULATORY_VERIFICATION',
          effective_from: '2026-01-01T00:00:00.000Z',
          fixed_charge_paise: 0,
          tariff_slabs: [
            {
              bracket_type: 'LOW_UPTO_500',
              slab_order: 1,
              from_unit: 0,
              to_unit: 200,
              rate_paise: 0,
              is_free_slab: true,
            },
          ],
        },
      ],
      tariff_audit_logs: [
        {
          id: 'al-1',
          tariff_version_id: 'tv-1',
          action: 'APPROVED',
          actor_role: 'ADMIN',
          notes: 'Initial schedule',
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    expect(tariffs.versions).toHaveLength(1);
    expect(tariffs.versions[0].lowBranchFreeUnits).toBe(200);
    expect(tariffs.auditLogs[0].tariffVersion?.code).toBe('TNPDCL-LT-IA-2026-V1');
  });
});
