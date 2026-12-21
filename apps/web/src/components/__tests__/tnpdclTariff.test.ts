import { describe, expect, it } from 'vitest';
import {
  buildDemoEBillPrediction,
  calculateLocalTnpdclPreview,
  formatInrFromPaise,
} from '@/lib/tnpdclTariff';

describe('Web TNPDCL Tariff Preview & INR Formatting', () => {
  it('computes exact slab totals across all reference boundary and cliff points', () => {
    const cases: Array<[number, number, 'LOW_UPTO_500' | 'HIGH_ABOVE_500']> = [
      [0, 0, 'LOW_UPTO_500'],
      [100, 0, 'LOW_UPTO_500'],
      [200, 0, 'LOW_UPTO_500'],
      [400, 94000, 'LOW_UPTO_500'],
      [500, 157000, 'LOW_UPTO_500'],
      [500.01, 204008, 'HIGH_ABOVE_500'],
      [501, 204840, 'HIGH_ABOVE_500'],
      [600, 288000, 'HIGH_ABOVE_500'],
      [800, 477000, 'HIGH_ABOVE_500'],
      [1000, 687000, 'HIGH_ABOVE_500'],
      [1001, 688155, 'HIGH_ABOVE_500'],
    ];

    for (const [units, expectedPaise, expectedBranch] of cases) {
      const res = calculateLocalTnpdclPreview(units);
      expect(res.totalPaise).toBe(expectedPaise);
      expect(res.eligibilityBranch).toBe(expectedBranch);
      expect(res.totalInr).toBeCloseTo(expectedPaise / 100, 2);
    }
  });

  it('guards NaN, Infinity, -Infinity, and negative inputs to deterministic zero-unit output', () => {
    for (const invalidUnits of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, -250.5]) {
      const res = calculateLocalTnpdclPreview(invalidUnits);
      expect(res.billedUnitsKwh).toBe(0);
      expect(res.eligibilityBranch).toBe('LOW_UPTO_500');
      expect(res.freeUnitsConsumed).toBe(0);
      expect(res.energyChargesPaise).toBe(0);
      expect(res.totalPaise).toBe(0);
      expect(res.totalInr).toBe(0);
      expect(Number.isFinite(res.rawInputUnitsKwh)).toBe(true);
      expect(res.slabs.every((s) => s.consumedUnits === 0 && s.chargePaise === 0)).toBe(true);
    }
  });

  it('formats paise into Indian Rupee currency string cleanly', () => {
    expect(formatInrFromPaise(157000)).toBe('₹1,570.00');
    expect(formatInrFromPaise(204840)).toBe('₹2,048.40');
  });

  it('builds consistent demo fallback with threshold & budget alerts', () => {
    const demo = buildDemoEBillPrediction('TN-TEST-1');
    expect(demo.telemetry.authoritativeProvenance).toBe('SIMULATED');
    expect(demo.prediction.likelyToExceed500).toBe(true);
    expect(demo.alerts.length).toBeGreaterThanOrEqual(2);
  });
});
