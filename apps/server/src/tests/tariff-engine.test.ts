import {
  DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
  TariffVersionConfig,
  calculateTnDomesticTariff,
  validateTariffConfig,
} from '../modules/billing/tariff.engine';

describe('TNPDCL LT-IA Domestic Tariff Calculation Engine (Paise Precision)', () => {
  it.each([
    [0, 'LOW_UPTO_500', 0, 0, 0],
    [100, 'LOW_UPTO_500', 100, 0, 0],
    [200, 'LOW_UPTO_500', 200, 0, 0],
    [400, 'LOW_UPTO_500', 200, 94000, 940],
    [500, 'LOW_UPTO_500', 200, 157000, 1570],
    [500.001, 'HIGH_ABOVE_500', 100, 204001, 2040.01],
    [501, 'HIGH_ABOVE_500', 100, 204840, 2048.4],
    [600, 'HIGH_ABOVE_500', 100, 288000, 2880],
    [800, 'HIGH_ABOVE_500', 100, 477000, 4770],
    [1000, 'HIGH_ABOVE_500', 100, 687000, 6870],
    [1001, 'HIGH_ABOVE_500', 100, 688155, 6881.55],
  ])(
    'calculates %d units accurately under branch %s',
    (units, expectedBranch, expectedFreeConsumed, expectedPaise, expectedInr) => {
      const result = calculateTnDomesticTariff({ totalUnitsKwh: units });

      expect(result.currency).toBe('INR');
      expect(result.eligibilityBranch).toBe(expectedBranch);
      expect(result.freeUnitsConsumed).toBe(expectedFreeConsumed);
      expect(result.totalPaise).toBe(expectedPaise);
      expect(result.totalInr).toBe(expectedInr);
    }
  );

  it('correctly captures the 500-to-501 unit subsidy threshold discontinuity (+₹478.40)', () => {
    const at500 = calculateTnDomesticTariff({ totalUnitsKwh: 500 });
    const at501 = calculateTnDomesticTariff({ totalUnitsKwh: 501 });

    expect(at500.eligibilityBranch).toBe('LOW_UPTO_500');
    expect(at500.freeUnitsAllowance).toBe(200);
    expect(at500.totalPaise).toBe(157000); // ₹1570.00

    expect(at501.eligibilityBranch).toBe('HIGH_ABOVE_500');
    expect(at501.freeUnitsAllowance).toBe(100);
    expect(at501.totalPaise).toBe(204840); // ₹2048.40

    const jumpPaise = at501.totalPaise - at500.totalPaise;
    expect(jumpPaise).toBe(47840); // ₹478.40 discontinuity cliff
    expect(at501.cliffImpact.cliffJumpPaise).toBe(47840);
    expect(at501.cliffImpact.lostSubsidyUnits).toBe(100);
  });

  it('handles fractional units slightly above 500 (e.g. 500.5 kWh) and decimal rounding modes without floating drift', () => {
    const exactHalf = calculateTnDomesticTariff({
      totalUnitsKwh: 500.5,
      unitRoundingMode: 'EXACT_DECIMAL',
    });
    expect(exactHalf.eligibilityBranch).toBe('HIGH_ABOVE_500');
    // 100*0 + 300*470 (141000) + 100*630 (63000) + 0.5*840 (420) = 204420 paise
    expect(exactHalf.totalPaise).toBe(204420);
    expect(exactHalf.totalInr).toBe(2044.2);

    const floored = calculateTnDomesticTariff({
      totalUnitsKwh: 500.49,
      unitRoundingMode: 'FLOOR_UNIT',
    });
    expect(floored.billedUnitsKwh).toBe(500);
    expect(floored.eligibilityBranch).toBe('LOW_UPTO_500');
    expect(floored.totalPaise).toBe(157000);

    const ceiled = calculateTnDomesticTariff({
      totalUnitsKwh: 500.01,
      unitRoundingMode: 'CEIL_UNIT',
    });
    expect(ceiled.billedUnitsKwh).toBe(501);
    expect(ceiled.eligibilityBranch).toBe('HIGH_ABOVE_500');
    expect(ceiled.totalPaise).toBe(204840);

    // Exact arithmetic precision on repeating-binary decimals
    const decimalPrecision = calculateTnDomesticTariff({
      totalUnitsKwh: 455.335,
      unitRoundingMode: 'EXACT_DECIMAL',
    });
    // 200*0 + 200*470 (94000) + 55.335*630 (34861.05 -> 34861 paise) = 128861 paise
    expect(decimalPrecision.totalPaise).toBe(128861);
  });

  it('supports tariff version changes with fixed charges and taxes without mutating baseline v1', () => {
    const revisedV2: TariffVersionConfig = {
      ...DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
      id: 'tnpdcl-lt-ia-2026-v2',
      code: 'TNPDCL-LT-IA-2026-V2',
      versionNumber: 2,
      verificationStatus: 'VERIFIED',
      fixedChargePaise: 5000, // ₹50.00 fixed charge
      taxRateBps: 500, // 5.00% duty
      slabs: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.slabs.map((s) =>
        s.branch === 'LOW_UPTO_500' && s.fromUnit === 201
          ? { ...s, ratePaise: 500 } // revised ₹5.00/unit
          : s
      ),
    };

    expect(validateTariffConfig(revisedV2)).toEqual([]);

    const v1Result = calculateTnDomesticTariff({ totalUnitsKwh: 300 });
    const v2Result = calculateTnDomesticTariff({
      totalUnitsKwh: 300,
      tariffConfig: revisedV2,
    });

    // Baseline V1 remains untouched: 100 * ₹4.70 = ₹470.00
    expect(v1Result.totalPaise).toBe(47000);
    // V2: Energy = 100*500 (50000), Fixed = 5000, Subtotal = 55000, Tax 5% = 2750 => 57750 paise
    expect(v2Result.energyChargesPaise).toBe(50000);
    expect(v2Result.fixedChargesPaise).toBe(5000);
    expect(v2Result.taxChargesPaise).toBe(2750);
    expect(v2Result.totalPaise).toBe(57750);
    expect(v2Result.tariffVersion.code).toBe('TNPDCL-LT-IA-2026-V2');
  });

  it('rejects malformed tariff configurations with slab gaps or negative values', () => {
    const broken: TariffVersionConfig = {
      ...DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
      slabs: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.slabs.filter((s) => s.fromUnit !== 201),
    };
    const errors = validateTariffConfig(broken);
    expect(errors.length).toBeGreaterThan(0);
  });

  it.each([NaN, Infinity, -Infinity, -0.01, -100, 1e308])(
    'rejects invalid or overflowing totalUnitsKwh (%s) without producing NaN',
    (invalidUnits) => {
      expect(() => calculateTnDomesticTariff({ totalUnitsKwh: invalidUnits })).toThrow();
    }
  );

  it('normalizes negative zero (-0) cleanly to 0 paise without -0 leakage', () => {
    const res = calculateTnDomesticTariff({ totalUnitsKwh: -0 });
    expect(Object.is(res.billedUnitsKwh, 0)).toBe(true);
    expect(Object.is(res.totalPaise, 0)).toBe(true);
    expect(Object.is(res.totalInr, 0)).toBe(true);
  });
});
