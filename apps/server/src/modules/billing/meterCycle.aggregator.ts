export type TelemetryProvenance = 'LIVE' | 'SIMULATED' | 'CACHED';

export interface RawMeterReadingInput {
  id?: string;
  meterId: string;
  value: number;
  cumulativeKwh?: number | null;
  timestamp: Date | string;
  createdAt?: Date | string;
  source?: string | null;
  provenance?: TelemetryProvenance | string | null;
  isDuplicate?: boolean;
  isAnomaly?: boolean;
}

export interface MeterLifecycleEventInput {
  id?: string;
  meterId: string;
  eventType: 'DEVICE_RESTART' | 'METER_REPLACEMENT' | 'COUNTER_RESET' | 'CYCLE_BOUNDARY';
  previousReadingKwh?: number | null;
  newBaselineKwh?: number | null;
  effectiveAt: Date | string;
  notes?: string | null;
}

export interface ProvenanceConsumptionBreakdown {
  provenance: TelemetryProvenance;
  consumedKwh: number;
  readingCount: number;
  firstTimestamp: string | null;
  lastTimestamp: string | null;
  resetCount: number;
  replacementCount: number;
  restartCount: number;
}

export interface CycleAggregationResult {
  cycleStart: string;
  cycleEnd: string;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  /** Primary authoritative consumption used for billing (LIVE preferred; never silently blends SIMULATED/CACHED into LIVE) */
  authoritativeProvenance: TelemetryProvenance | 'NONE';
  consumedKwh: number;
  liveKwh: number;
  simulatedKwh: number;
  cachedKwh: number;
  mixedProvenanceDetected: boolean;
  provenanceList: TelemetryProvenance[];
  byProvenance: Record<TelemetryProvenance, ProvenanceConsumptionBreakdown>;
  dailyAverageKwh: number;
  recentDailyRatesKwh: number[];
  quality: {
    rawReadingsCount: number;
    validReadingsCount: number;
    duplicateCount: number;
    outOfOrderCount: number;
    missingGapCount: number;
    maxGapHours: number;
    implicitResetCount: number;
    explicitResetCount: number;
    meterReplacementCount: number;
    deviceRestartCount: number;
    anomalyCount: number;
    usesCumulativeRegister: boolean;
    warnings: string[];
  };
}

export interface BiMonthlyCycleWindow {
  cycleStart: Date;
  cycleEnd: Date;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  label: string;
}

/**
 * Resolves a calendar bi-monthly TNPDCL domestic billing cycle (Jan-Feb, Mar-Apr, ..., Nov-Dec)
 * unless custom boundaries are supplied.
 */
export function resolveBiMonthlyCycle(
  referenceDate: Date = new Date(),
  customStart?: Date | string,
  customEnd?: Date | string
): BiMonthlyCycleWindow {
  if (customStart && customEnd) {
    const start = new Date(customStart);
    const end = new Date(customEnd);
    const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)));
    const nowClamped = Math.min(Math.max(referenceDate.getTime(), start.getTime()), end.getTime());
    const elapsedDays = Math.max(1, Math.ceil((nowClamped - start.getTime()) / (24 * 60 * 60 * 1000)));
    const remainingDays = Math.max(0, totalDays - elapsedDays);
    return {
      cycleStart: start,
      cycleEnd: end,
      totalDays,
      elapsedDays,
      remainingDays,
      label: `${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}`,
    };
  }

  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth(); // 0..11
  const pairStartMonth = month % 2 === 0 ? month : month - 1;
  const cycleStart = new Date(Date.UTC(year, pairStartMonth, 1, 0, 0, 0, 0));
  const cycleEnd = new Date(Date.UTC(year, pairStartMonth + 2, 1, 0, 0, 0, 0));

  const totalDays = Math.max(1, Math.round((cycleEnd.getTime() - cycleStart.getTime()) / (24 * 60 * 60 * 1000)));
  const elapsedMs = Math.max(0, Math.min(referenceDate.getTime(), cycleEnd.getTime()) - cycleStart.getTime());
  const elapsedDays = Math.max(1, Math.ceil(elapsedMs / (24 * 60 * 60 * 1000)));
  const remainingDays = Math.max(0, totalDays - elapsedDays);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const label = `${monthNames[pairStartMonth]}-${monthNames[pairStartMonth + 1]} ${year}`;

  return {
    cycleStart,
    cycleEnd,
    totalDays,
    elapsedDays,
    remainingDays,
    label,
  };
}

export function resolveProvenance(reading: RawMeterReadingInput): TelemetryProvenance {
  const explicit = (reading.provenance || '').toUpperCase();
  if (explicit === 'LIVE' || explicit === 'SIMULATED' || explicit === 'CACHED') {
    return explicit as TelemetryProvenance;
  }
  const source = (reading.source || '').toUpperCase();
  if (source === 'ESTIMATED') return 'SIMULATED';
  if (source === 'CACHED') return 'CACHED';
  return 'LIVE';
}

function toMs(d: Date | string): number {
  return d instanceof Date ? d.getTime() : new Date(d).getTime();
}

function emptyBreakdown(provenance: TelemetryProvenance): ProvenanceConsumptionBreakdown {
  return {
    provenance,
    consumedKwh: 0,
    readingCount: 0,
    firstTimestamp: null,
    lastTimestamp: null,
    resetCount: 0,
    replacementCount: 0,
    restartCount: 0,
  };
}

/**
 * Aggregates bi-monthly consumption from cumulative PZEM-004T readings (or fallback delta readings)
 * per meter and per provenance stream without silently blending LIVE, SIMULATED, and CACHED data.
 */
export function aggregateCycleConsumption(params: {
  readings: RawMeterReadingInput[];
  lifecycleEvents?: MeterLifecycleEventInput[];
  cycleStart: Date | string;
  cycleEnd: Date | string;
  referenceDate?: Date;
  expectedMaxGapHours?: number;
  allowSimulatedFallback?: boolean;
  allowCachedFallback?: boolean;
}): CycleAggregationResult {
  const cycleStartDate = new Date(params.cycleStart);
  const cycleEndDate = new Date(params.cycleEnd);
  const cycleStartMs = cycleStartDate.getTime();
  const cycleEndMs = cycleEndDate.getTime();
  const refDate = params.referenceDate || new Date();
  const expectedGapHours = params.expectedMaxGapHours ?? 12;

  const cycle = resolveBiMonthlyCycle(refDate, cycleStartDate, cycleEndDate);
  const warnings: string[] = [];

  // Filter strictly inside cycle window [cycleStart, cycleEnd]
  const inWindow = params.readings.filter((r) => {
    const t = toMs(r.timestamp);
    return Number.isFinite(t) && t >= cycleStartMs && t <= cycleEndMs && Number.isFinite(r.value);
  });

  // Track out-of-order timestamps in incoming stream
  let outOfOrderCount = 0;
  for (let i = 1; i < inWindow.length; i++) {
    if (toMs(inWindow[i].timestamp) < toMs(inWindow[i - 1].timestamp)) {
      outOfOrderCount++;
    }
  }
  if (outOfOrderCount > 0) {
    warnings.push(`Re-ordered ${outOfOrderCount} out-of-order telemetry reading(s).`);
  }

  // Sort deterministically by timestamp, then createdAt
  const sorted = [...inWindow].sort((a, b) => {
    const dt = toMs(a.timestamp) - toMs(b.timestamp);
    if (dt !== 0) return dt;
    return toMs(a.createdAt || a.timestamp) - toMs(b.createdAt || b.timestamp);
  });

  // Deduplicate exact timestamp + meterId + cumulative/value pairs or flagged duplicates
  const seenKeys = new Set<string>();
  const deduped: RawMeterReadingInput[] = [];
  let duplicateCount = 0;

  for (const r of sorted) {
    if (r.isDuplicate) {
      duplicateCount++;
      continue;
    }
    const prov = resolveProvenance(r);
    const keyVal = r.cumulativeKwh !== null && r.cumulativeKwh !== undefined ? `C:${r.cumulativeKwh}` : `V:${r.value}`;
    const key = `${r.meterId}|${prov}|${toMs(r.timestamp)}|${keyVal}`;
    if (seenKeys.has(key)) {
      duplicateCount++;
      continue;
    }
    seenKeys.add(key);
    deduped.push(r);
  }
  if (duplicateCount > 0) {
    warnings.push(`Filtered ${duplicateCount} duplicate reading(s).`);
  }

  const eventsInWindow = (params.lifecycleEvents || [])
    .filter((e) => {
      const t = toMs(e.effectiveAt);
      return Number.isFinite(t) && t >= cycleStartMs && t <= cycleEndMs;
    })
    .sort((a, b) => toMs(a.effectiveAt) - toMs(b.effectiveAt));

  const byProvenance: Record<TelemetryProvenance, ProvenanceConsumptionBreakdown> = {
    LIVE: emptyBreakdown('LIVE'),
    SIMULATED: emptyBreakdown('SIMULATED'),
    CACHED: emptyBreakdown('CACHED'),
  };

  let missingGapCount = 0;
  let maxGapHours = 0;
  let implicitResetCount = 0;
  let explicitResetCount = 0;
  let meterReplacementCount = 0;
  let deviceRestartCount = 0;
  let anyCumulativeRegister = false;

  // Daily buckets for authoritative provenance (populated after grouping)
  const dailyByProv: Record<TelemetryProvenance, Map<string, number>> = {
    LIVE: new Map(),
    SIMULATED: new Map(),
    CACHED: new Map(),
  };

  // Group by (provenance, meterId) so multi-meter & provenance streams never contaminate each other
  const groups = new Map<string, RawMeterReadingInput[]>();
  for (const r of deduped) {
    const prov = resolveProvenance(r);
    const gKey = `${prov}::${r.meterId}`;
    const list = groups.get(gKey) || [];
    list.push(r);
    groups.set(gKey, list);
  }

  for (const [gKey, meterReadings] of groups.entries()) {
    const [provStr, meterId] = gKey.split('::');
    const prov = provStr as TelemetryProvenance;
    const summary = byProvenance[prov];
    summary.readingCount += meterReadings.length;

    if (meterReadings.length > 0) {
      const firstIso = new Date(meterReadings[0].timestamp).toISOString();
      const lastIso = new Date(meterReadings[meterReadings.length - 1].timestamp).toISOString();
      if (!summary.firstTimestamp || firstIso < summary.firstTimestamp) summary.firstTimestamp = firstIso;
      if (!summary.lastTimestamp || lastIso > summary.lastTimestamp) summary.lastTimestamp = lastIso;
    }

    const meterEvents = eventsInWindow.filter((e) => e.meterId === meterId);
    let eventIdx = 0;
    const meterHasCumulative = meterReadings.some(
      (r) => r.cumulativeKwh !== null && r.cumulativeKwh !== undefined && Number.isFinite(r.cumulativeKwh)
    );
    if (meterHasCumulative) anyCumulativeRegister = true;

    let prevReading: RawMeterReadingInput | null = null;
    let segmentStartCumulative: number | null = null;
    let prevCumulative: number | null = null;
    let meterTotalKwh = 0;

    for (const r of meterReadings) {
      const rMs = toMs(r.timestamp);
      const dayKey = new Date(rMs).toISOString().slice(0, 10);

      // Gap inspection
      if (prevReading) {
        const gapHours = (rMs - toMs(prevReading.timestamp)) / (60 * 60 * 1000);
        if (gapHours > maxGapHours) maxGapHours = gapHours;
        if (gapHours > expectedGapHours) {
          missingGapCount++;
        }
      }

      // Process all lifecycle events up to this reading in chronological order without clobbering earlier events
      let pendingClosingExtra = 0;
      let restartBaselineEvent: MeterLifecycleEventInput | null = null;
      while (eventIdx < meterEvents.length && toMs(meterEvents[eventIdx].effectiveAt) <= rMs) {
        const ev = meterEvents[eventIdx++];
        if (ev.eventType === 'COUNTER_RESET') {
          explicitResetCount++;
          summary.resetCount++;
        } else if (ev.eventType === 'METER_REPLACEMENT') {
          meterReplacementCount++;
          summary.replacementCount++;
        } else if (ev.eventType === 'DEVICE_RESTART') {
          deviceRestartCount++;
          summary.restartCount++;
        }

        if (!meterHasCumulative) continue;

        if (ev.eventType === 'COUNTER_RESET' || ev.eventType === 'METER_REPLACEMENT') {
          if (
            prevCumulative !== null &&
            ev.previousReadingKwh !== null &&
            ev.previousReadingKwh !== undefined &&
            Number.isFinite(ev.previousReadingKwh) &&
            ev.previousReadingKwh > prevCumulative
          ) {
            pendingClosingExtra += ev.previousReadingKwh - prevCumulative;
          }
          const baseline =
            ev.newBaselineKwh !== null &&
            ev.newBaselineKwh !== undefined &&
            Number.isFinite(ev.newBaselineKwh)
              ? ev.newBaselineKwh
              : 0;
          segmentStartCumulative = baseline;
          prevCumulative = baseline;
          restartBaselineEvent = null;
        } else if (ev.eventType === 'CYCLE_BOUNDARY') {
          if (
            prevCumulative === null &&
            ev.newBaselineKwh !== null &&
            ev.newBaselineKwh !== undefined &&
            Number.isFinite(ev.newBaselineKwh)
          ) {
            segmentStartCumulative = ev.newBaselineKwh;
            prevCumulative = ev.newBaselineKwh;
          } else if (
            prevCumulative !== null &&
            ev.previousReadingKwh !== null &&
            ev.previousReadingKwh !== undefined &&
            Number.isFinite(ev.previousReadingKwh) &&
            ev.previousReadingKwh > prevCumulative &&
            ev.newBaselineKwh !== null &&
            ev.newBaselineKwh !== undefined &&
            Number.isFinite(ev.newBaselineKwh) &&
            ev.newBaselineKwh > 0
          ) {
            pendingClosingExtra += ev.previousReadingKwh - prevCumulative;
            segmentStartCumulative = ev.newBaselineKwh;
            prevCumulative = ev.newBaselineKwh;
          }
        } else if (ev.eventType === 'DEVICE_RESTART') {
          // PZEM-004T retains cumulative kWh in EEPROM across ESP32 restarts; keep continuity
          // unless an explicit non-zero baseline reset or backward cumulative drop occurred.
          const hasExplicitNonZeroReset =
            ev.newBaselineKwh !== null &&
            ev.newBaselineKwh !== undefined &&
            Number.isFinite(ev.newBaselineKwh) &&
            ev.newBaselineKwh > 0;
          if (hasExplicitNonZeroReset) {
            if (
              prevCumulative !== null &&
              ev.previousReadingKwh !== null &&
              ev.previousReadingKwh !== undefined &&
              Number.isFinite(ev.previousReadingKwh) &&
              ev.previousReadingKwh > prevCumulative
            ) {
              pendingClosingExtra += ev.previousReadingKwh - prevCumulative;
            }
            segmentStartCumulative = ev.newBaselineKwh!;
            prevCumulative = ev.newBaselineKwh!;
            restartBaselineEvent = null;
          } else {
            restartBaselineEvent = ev;
          }
        }
      }

      if (meterHasCumulative && r.cumulativeKwh !== null && r.cumulativeKwh !== undefined) {
        const currCum = r.cumulativeKwh;
        if (segmentStartCumulative === null || prevCumulative === null) {
          segmentStartCumulative = currCum;
          prevCumulative = currCum;
        } else if (currCum + 0.001 < prevCumulative) {
          if (restartBaselineEvent) {
            // Annotated DEVICE_RESTART where cumulative register actually dropped backwards
            const closingExtra =
              restartBaselineEvent.previousReadingKwh !== null &&
              restartBaselineEvent.previousReadingKwh !== undefined &&
              restartBaselineEvent.previousReadingKwh > prevCumulative
                ? restartBaselineEvent.previousReadingKwh - prevCumulative
                : 0;
            const delta = pendingClosingExtra + closingExtra + Math.max(0, currCum);
            meterTotalKwh += delta;
            dailyByProv[prov].set(dayKey, (dailyByProv[prov].get(dayKey) || 0) + delta);
            segmentStartCumulative = 0;
            prevCumulative = currCum;
          } else {
            // Implicit counter reset / restart detected (PZEM register dropped backwards)
            implicitResetCount++;
            summary.resetCount++;
            const delta = pendingClosingExtra + Math.max(0, currCum);
            meterTotalKwh += delta;
            dailyByProv[prov].set(dayKey, (dailyByProv[prov].get(dayKey) || 0) + delta);
            segmentStartCumulative = 0;
            prevCumulative = currCum;
          }
        } else {
          const delta = pendingClosingExtra + Math.max(0, currCum - prevCumulative);
          meterTotalKwh += delta;
          dailyByProv[prov].set(dayKey, (dailyByProv[prov].get(dayKey) || 0) + delta);
          prevCumulative = currCum;
        }
      } else {
        // Legacy incremental kWh reading mode
        const delta = Math.max(0, r.value);
        meterTotalKwh += delta;
        dailyByProv[prov].set(dayKey, (dailyByProv[prov].get(dayKey) || 0) + delta);
      }

      prevReading = r;
    }

    summary.consumedKwh = Math.round((summary.consumedKwh + meterTotalKwh) * 1000) / 1000;
  }

  if (missingGapCount > 0) {
    warnings.push(
      `Detected ${missingGapCount} telemetry gap(s) exceeding ${expectedGapHours}h (max ${maxGapHours.toFixed(1)}h).`
    );
  }
  if (implicitResetCount > 0) {
    warnings.push(`Detected ${implicitResetCount} unannotated cumulative counter drop(s); segmented as counter reset.`);
  }

  const provenanceList = (['LIVE', 'SIMULATED', 'CACHED'] as TelemetryProvenance[]).filter(
    (p) => byProvenance[p].readingCount > 0
  );
  const mixedProvenanceDetected = provenanceList.length > 1;
  if (mixedProvenanceDetected) {
    warnings.push(
      `Mixed telemetry provenances present (${provenanceList.join(', ')}). Kept separated; billing uses ${byProvenance.LIVE.readingCount > 0 ? 'LIVE' : provenanceList[0]} stream.`
    );
  }

  let authoritativeProvenance: TelemetryProvenance | 'NONE' = 'NONE';
  if (byProvenance.LIVE.readingCount > 0) {
    authoritativeProvenance = 'LIVE';
  } else if (params.allowCachedFallback !== false && byProvenance.CACHED.readingCount > 0) {
    authoritativeProvenance = 'CACHED';
    warnings.push('No LIVE telemetry in billing cycle; showing CACHED stream explicitly.');
  } else if (params.allowSimulatedFallback && byProvenance.SIMULATED.readingCount > 0) {
    authoritativeProvenance = 'SIMULATED';
    warnings.push('No LIVE telemetry in billing cycle; showing SIMULATED stream explicitly.');
  } else if (provenanceList.length > 0) {
    warnings.push(`Excluded non-LIVE stream(s): ${provenanceList.join(', ')} (explicit opt-in required).`);
  }

  const consumedKwh =
    authoritativeProvenance === 'NONE' ? 0 : byProvenance[authoritativeProvenance].consumedKwh;
  const anomalyCount = deduped.filter(
    (r) =>
      Boolean(r.isAnomaly) &&
      (authoritativeProvenance === 'NONE' || resolveProvenance(r) === authoritativeProvenance)
  ).length;
  const dailyAverageKwh = Math.round((consumedKwh / cycle.elapsedDays) * 1000) / 1000;

  const recentDailyRatesKwh =
    authoritativeProvenance === 'NONE'
      ? []
      : Array.from(dailyByProv[authoritativeProvenance].entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([, val]) => Math.round(val * 1000) / 1000);

  return {
    cycleStart: cycleStartDate.toISOString(),
    cycleEnd: cycleEndDate.toISOString(),
    totalDays: cycle.totalDays,
    elapsedDays: cycle.elapsedDays,
    remainingDays: cycle.remainingDays,
    authoritativeProvenance,
    consumedKwh,
    liveKwh: byProvenance.LIVE.consumedKwh,
    simulatedKwh: byProvenance.SIMULATED.consumedKwh,
    cachedKwh: byProvenance.CACHED.consumedKwh,
    mixedProvenanceDetected,
    provenanceList,
    byProvenance,
    dailyAverageKwh,
    recentDailyRatesKwh,
    quality: {
      rawReadingsCount: params.readings.length,
      validReadingsCount: deduped.length,
      duplicateCount,
      outOfOrderCount,
      missingGapCount,
      maxGapHours: Math.round(maxGapHours * 100) / 100,
      implicitResetCount,
      explicitResetCount,
      meterReplacementCount,
      deviceRestartCount,
      anomalyCount,
      usesCumulativeRegister: anyCumulativeRegister,
      warnings,
    },
  };
}
