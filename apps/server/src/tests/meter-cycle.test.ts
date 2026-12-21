import {
  aggregateCycleConsumption,
  resolveBiMonthlyCycle,
} from '../modules/billing/meterCycle.aggregator';
import { evaluateBillingAlerts } from '../modules/billing/billing.alerts';
import { calculateTnDomesticTariff } from '../modules/billing/tariff.engine';

describe('PZEM-004T Cumulative Cycle Aggregator & Alerts', () => {
  const cycleStart = '2026-07-01T00:00:00.000Z';
  const cycleEnd = '2026-09-01T00:00:00.000Z';

  it('resolves Tamil Nadu bi-monthly cycle boundaries deterministically', () => {
    const ref = new Date('2026-07-31T12:00:00.000Z');
    const cycle = resolveBiMonthlyCycle(ref);
    expect(cycle.cycleStart.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(cycle.cycleEnd.toISOString()).toBe('2026-09-01T00:00:00.000Z');
    expect(cycle.label).toBe('Jul-Aug 2026');
    expect(cycle.totalDays).toBe(62);
  });

  it('handles out-of-order timestamps, duplicate readings, and missing telemetry gaps', () => {
    const result = aggregateCycleConsumption({
      cycleStart,
      cycleEnd,
      referenceDate: new Date('2026-07-10T00:00:00.000Z'),
      expectedMaxGapHours: 24,
      readings: [
        // Out of order + duplicate
        { meterId: 'm1', value: 120, cumulativeKwh: 1120, timestamp: '2026-07-05T10:00:00Z', provenance: 'LIVE' },
        { meterId: 'm1', value: 100, cumulativeKwh: 1000, timestamp: '2026-07-01T10:00:00Z', provenance: 'LIVE' },
        { meterId: 'm1', value: 100, cumulativeKwh: 1000, timestamp: '2026-07-01T10:00:00Z', provenance: 'LIVE' }, // duplicate
        { meterId: 'm1', value: 150, cumulativeKwh: 1270, timestamp: '2026-07-08T10:00:00Z', provenance: 'LIVE' },
      ],
    });

    // Cumulative range 1000 -> 1270 = 270 kWh exact (despite out-of-order + duplicate)
    expect(result.consumedKwh).toBe(270);
    expect(result.quality.duplicateCount).toBe(1);
    expect(result.quality.outOfOrderCount).toBeGreaterThanOrEqual(1);
    expect(result.quality.missingGapCount).toBe(2); // 96h gap + 72h gap
    expect(result.quality.maxGapHours).toBe(96);
  });

  it('handles counter resets, device restarts, and meter replacement cleanly without losing usage', () => {
    const result = aggregateCycleConsumption({
      cycleStart,
      cycleEnd,
      referenceDate: new Date('2026-07-20T00:00:00.000Z'),
      readings: [
        { meterId: 'm1', value: 0, cumulativeKwh: 500, timestamp: '2026-07-01T00:00:00Z', provenance: 'LIVE' },
        { meterId: 'm1', value: 100, cumulativeKwh: 650, timestamp: '2026-07-05T00:00:00Z', provenance: 'LIVE' },
        // Old meter ends at 700, replaced on Jul 08 with baseline 10 kWh, then reaches 110 kWh
        { meterId: 'm1', value: 0, cumulativeKwh: 110, timestamp: '2026-07-10T00:00:00Z', provenance: 'LIVE' },
        // ESP32 restart/counter reset drop back to 45 kWh on Jul 15
        { meterId: 'm1', value: 0, cumulativeKwh: 45, timestamp: '2026-07-15T00:00:00Z', provenance: 'LIVE' },
      ],
      lifecycleEvents: [
        {
          meterId: 'm1',
          eventType: 'METER_REPLACEMENT',
          previousReadingKwh: 700,
          newBaselineKwh: 10,
          effectiveAt: '2026-07-08T00:00:00Z',
        },
      ],
    });

    // Segment 1: 650 - 500 = 150
    // Replacement gap closing + new segment: (700 - 650) + (110 - 10) = 50 + 100 = 150
    // Implicit counter reset after 110 -> 45: +45
    // Total = 150 + 150 + 45 = 345 kWh
    expect(result.consumedKwh).toBe(345);
    expect(result.quality.meterReplacementCount).toBe(1);
    expect(result.quality.implicitResetCount).toBe(1);
  });

  it('never silently mixes LIVE, SIMULATED, and CACHED streams', () => {
    const result = aggregateCycleConsumption({
      cycleStart,
      cycleEnd,
      referenceDate: new Date('2026-07-15T00:00:00.000Z'),
      readings: [
        { meterId: 'm1', value: 0, cumulativeKwh: 100, timestamp: '2026-07-01T00:00:00Z', source: 'SMART_METER', provenance: 'LIVE' },
        { meterId: 'm1', value: 0, cumulativeKwh: 220, timestamp: '2026-07-05T00:00:00Z', source: 'SMART_METER', provenance: 'LIVE' },
        { meterId: 'm1', value: 500, cumulativeKwh: 800, timestamp: '2026-07-06T00:00:00Z', source: 'ESTIMATED', provenance: 'SIMULATED' },
        { meterId: 'm1', value: 500, cumulativeKwh: 1400, timestamp: '2026-07-07T00:00:00Z', source: 'ESTIMATED', provenance: 'SIMULATED' },
        { meterId: 'm1', value: 0, cumulativeKwh: 300, timestamp: '2026-07-08T00:00:00Z', source: 'CACHED', provenance: 'CACHED' },
        { meterId: 'm1', value: 0, cumulativeKwh: 330, timestamp: '2026-07-09T00:00:00Z', source: 'CACHED', provenance: 'CACHED' },
      ],
    });

    expect(result.mixedProvenanceDetected).toBe(true);
    expect(result.authoritativeProvenance).toBe('LIVE');
    expect(result.consumedKwh).toBe(120); // Only LIVE delta (220 - 100)
    expect(result.liveKwh).toBe(120);
    expect(result.simulatedKwh).toBe(600); // Tracked separately (1400 - 800)
    expect(result.cachedKwh).toBe(30); // Tracked separately (330 - 300)
  });

  it('triggers threshold approaching, exceeded, cliff impact, and budget alerts accurately', () => {
    const predictedBill = calculateTnDomesticTariff({ totalUnitsKwh: 525 });
    const alerts = evaluateBillingAlerts({
      actualConsumedKwh: 460,
      predictedTotalKwh: 525,
      dailyAverageKwh: 11.5,
      previousCycleKwh: 400,
      cycleBudgetPaise: 180000, // ₹1800 budget
      predictedBill,
      anomalyCount: 1,
    });

    const types = alerts.map((a) => a.type);
    expect(types).toContain('THRESHOLD_APPROACHING');
    expect(types).toContain('THRESHOLD_EXCEEDED');
    expect(types).toContain('HIGH_CONSUMPTION');
    expect(types).toContain('BUDGET_EXCEEDED');
    expect(types).toContain('ANOMALY_DETECTED');

    const cliffAlert = alerts.find((a) => a.type === 'THRESHOLD_EXCEEDED');
    expect(cliffAlert?.financialImpactPaise).toBe(47840);
    expect(cliffAlert?.description).toContain('₹478.40');
  });

  it('preserves PZEM-004T cumulative continuity across DEVICE_RESTART with default newBaselineKwh=0', () => {
    const result = aggregateCycleConsumption({
      cycleStart,
      cycleEnd,
      referenceDate: new Date('2026-07-20T00:00:00.000Z'),
      readings: [
        { meterId: 'm1', value: 0, cumulativeKwh: 500, timestamp: '2026-07-01T00:00:00Z', provenance: 'LIVE' },
        { meterId: 'm1', value: 0, cumulativeKwh: 650, timestamp: '2026-07-05T00:00:00Z', provenance: 'LIVE' },
        // ESP32 reboots on Jul 08, PZEM EEPROM retains 650 and advances to 675
        { meterId: 'm1', value: 0, cumulativeKwh: 675, timestamp: '2026-07-10T00:00:00Z', provenance: 'LIVE' },
      ],
      lifecycleEvents: [
        {
          meterId: 'm1',
          eventType: 'DEVICE_RESTART',
          newBaselineKwh: 0,
          effectiveAt: '2026-07-08T00:00:00Z',
        },
      ],
    });

    // 650 - 500 = 150, then continuous 675 - 650 = 25 => 175 kWh (NOT 150 + 675)
    expect(result.consumedKwh).toBe(175);
    expect(result.quality.deviceRestartCount).toBe(1);
    expect(result.quality.implicitResetCount).toBe(0);
  });

  it('handles DEVICE_RESTART when cumulative register actually dropped backwards', () => {
    const result = aggregateCycleConsumption({
      cycleStart,
      cycleEnd,
      referenceDate: new Date('2026-07-20T00:00:00.000Z'),
      readings: [
        { meterId: 'm1', value: 0, cumulativeKwh: 500, timestamp: '2026-07-01T00:00:00Z', provenance: 'LIVE' },
        { meterId: 'm1', value: 0, cumulativeKwh: 650, timestamp: '2026-07-05T00:00:00Z', provenance: 'LIVE' },
        { meterId: 'm1', value: 0, cumulativeKwh: 18, timestamp: '2026-07-10T00:00:00Z', provenance: 'LIVE' },
      ],
      lifecycleEvents: [
        {
          meterId: 'm1',
          eventType: 'DEVICE_RESTART',
          previousReadingKwh: 660,
          newBaselineKwh: 0,
          effectiveAt: '2026-07-08T00:00:00Z',
        },
      ],
    });

    // 150 + (660 - 650) + 18 = 178 kWh
    expect(result.consumedKwh).toBe(178);
    expect(result.quality.deviceRestartCount).toBe(1);
    expect(result.quality.implicitResetCount).toBe(0);
  });

  it('processes multiple lifecycle events before a reading in order and honors CYCLE_BOUNDARY on first reading', () => {
    const result = aggregateCycleConsumption({
      cycleStart,
      cycleEnd,
      referenceDate: new Date('2026-07-20T00:00:00.000Z'),
      readings: [
        { meterId: 'm1', value: 0, cumulativeKwh: 525, timestamp: '2026-07-01T12:00:00Z', provenance: 'LIVE' },
        { meterId: 'm1', value: 0, cumulativeKwh: 600, timestamp: '2026-07-05T00:00:00Z', provenance: 'LIVE' },
        // Before reading 3: METER_REPLACEMENT (prev 620, baseline 10) followed by DEVICE_RESTART (baseline 0)
        { meterId: 'm1', value: 0, cumulativeKwh: 45, timestamp: '2026-07-10T00:00:00Z', provenance: 'LIVE' },
      ],
      lifecycleEvents: [
        {
          meterId: 'm1',
          eventType: 'CYCLE_BOUNDARY',
          newBaselineKwh: 500,
          effectiveAt: '2026-07-01T00:00:00Z',
        },
        {
          meterId: 'm1',
          eventType: 'METER_REPLACEMENT',
          previousReadingKwh: 620,
          newBaselineKwh: 10,
          effectiveAt: '2026-07-07T00:00:00Z',
        },
        {
          meterId: 'm1',
          eventType: 'DEVICE_RESTART',
          newBaselineKwh: 0,
          effectiveAt: '2026-07-08T00:00:00Z',
        },
      ],
    });

    // CYCLE_BOUNDARY baseline 500 -> 525 = 25
    // 525 -> 600 = 75
    // METER_REPLACEMENT closing (620 - 600 = 20) + new segment (45 - 10 = 35, preserved across DEVICE_RESTART) = 55
    // Total = 25 + 75 + 55 = 155 kWh
    expect(result.consumedKwh).toBe(155);
    expect(result.quality.meterReplacementCount).toBe(1);
    expect(result.quality.deviceRestartCount).toBe(1);
  });
});
