'use client';

import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Calculator, Lightning, WarningCircle } from '@phosphor-icons/react';
import {
  calculateLocalTnpdclPreview,
  formatInrFromPaise,
} from '@/lib/tnpdclTariff';

const QUICK_UNIT_SAMPLES = [200, 450, 500, 501, 750] as const;

export function TariffExplorerIsland() {
  const shouldReduceMotion = useReducedMotion();
  const [unitsInput, setUnitsInput] = useState<string>('501');

  const numericUnits = useMemo(() => {
    const parsed = Number(unitsInput);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(parsed, 5000);
  }, [unitsInput]);

  const result = useMemo(
    () => calculateLocalTnpdclPreview(numericUnits),
    [numericUnits]
  );

  const isAbove500 = result.eligibilityBranch === 'HIGH_ABOVE_500';
  const sliderPercent = Math.min(100, Math.round((numericUnits / 1200) * 100));

  return (
    <div
      className="rounded-xl border p-6 sm:p-8"
      style={{
        borderColor: 'var(--pg-border)',
        backgroundColor: 'var(--pg-surface)',
        boxShadow: 'var(--pg-shadow)',
      }}
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-2">
            <label
              htmlFor="landing-kwh-input"
              className="block text-sm font-semibold"
              style={{ color: 'var(--pg-ink)' }}
            >
              Bi-monthly meter units (kWh)
            </label>
            <input
              id="landing-kwh-input"
              type="number"
              min={0}
              max={5000}
              step={1}
              value={unitsInput}
              onChange={(e) => setUnitsInput(e.target.value)}
              placeholder="Enter units, e.g. 500"
              className="h-11 w-full rounded-lg border px-3.5 font-mono text-base font-medium outline-none transition focus:ring-2"
              style={{
                borderColor: 'var(--pg-border)',
                backgroundColor: 'var(--pg-bg)',
                color: 'var(--pg-ink)',
              }}
            />
            <p className="text-xs" style={{ color: 'var(--pg-muted)' }}>
              Uses integer-paise TNPDCL LT-IA slab rules with half-up unit billing.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="landing-kwh-slider"
              className="block text-xs font-medium"
              style={{ color: 'var(--pg-muted)' }}
            >
              Sweep consumption window (0 to 1,200 kWh)
            </label>
            <input
              id="landing-kwh-slider"
              type="range"
              min={0}
              max={1200}
              step={1}
              value={Math.min(1200, Math.round(numericUnits))}
              onChange={(e) => setUnitsInput(e.target.value)}
              className="w-full cursor-pointer accent-emerald-600"
            />
            <div className="flex justify-between font-mono text-xs" style={{ color: 'var(--pg-muted)' }}>
              <span>0 kWh</span>
              <span>500 threshold ({sliderPercent}%)</span>
              <span>1,200 kWh</span>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium" style={{ color: 'var(--pg-muted)' }}>
              Compare threshold presets
            </span>
            <div className="flex flex-wrap gap-2">
              {QUICK_UNIT_SAMPLES.map((preset) => {
                const selected = numericUnits === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setUnitsInput(String(preset))}
                    className="rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-transform active:scale-[0.98]"
                    style={{
                      borderColor: selected ? 'var(--pg-accent)' : 'var(--pg-border)',
                      backgroundColor: selected ? 'var(--pg-accent)' : 'var(--pg-bg)',
                      color: selected ? 'var(--pg-cta-text)' : 'var(--pg-ink)',
                    }}
                  >
                    {preset} u
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-5 lg:col-span-7">
          <div
            className="flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-end sm:justify-between"
            style={{
              borderColor: 'var(--pg-border)',
              backgroundColor: 'var(--pg-surface-alt)',
            }}
          >
            <div>
              <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--pg-muted)' }}>
                <Calculator size={16} weight="regular" />
                <span>Estimated LT-IA cycle settlement</span>
              </div>
              <motion.div
                key={result.totalPaise}
                initial={shouldReduceMotion ? false : { opacity: 0.65, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 180, damping: 22 }}
                className="mt-1 font-mono text-3xl font-bold tracking-tight sm:text-4xl"
                style={{ color: 'var(--pg-ink)' }}
              >
                {formatInrFromPaise(result.totalPaise)}
              </motion.div>
            </div>

            <div className="flex flex-col items-start gap-1 sm:items-end">
              <span
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-mono text-xs font-semibold"
                style={{
                  borderColor: 'var(--pg-accent-ink)',
                  backgroundColor: 'var(--pg-accent-tint)',
                  color: 'var(--pg-accent-ink)',
                }}
              >
                <Lightning size={14} weight="fill" />
                <span>{isAbove500 ? 'ABOVE 500 SCHEDULE' : 'UP TO 500 SCHEDULE'}</span>
              </span>
              <span className="font-mono text-xs" style={{ color: 'var(--pg-muted)' }}>
                {isAbove500 ? '100 free units applied' : '200 free units applied'}
              </span>
            </div>
          </div>

          {isAbove500 && (
            <div
              className="flex items-start gap-3 rounded-xl border p-4 text-sm"
              style={{
                borderColor: 'var(--pg-accent-ink)',
                backgroundColor: 'var(--pg-accent-tint)',
                color: 'var(--pg-ink)',
              }}
            >
              <WarningCircle size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--pg-accent-ink)' }} />
              <p className="leading-snug">
                Crossing 500 units shifts the cycle from 200 to 100 free units, increasing unit billing at 501 kWh by INR 478.40 compared with 500 kWh.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {result.slabs.map((slab) => (
              <div
                key={`${slab.fromUnit}-${slab.toUnit ?? 'plus'}`}
                className="flex items-center justify-between rounded-xl border px-4 py-3"
                style={{
                  borderColor: 'var(--pg-border)',
                  backgroundColor: 'var(--pg-bg)',
                }}
              >
                <div>
                  <div className="font-mono text-xs font-semibold" style={{ color: 'var(--pg-ink)' }}>
                    {slab.fromUnit} to {slab.toUnit ?? 'above'} u
                  </div>
                  <div className="font-mono text-xs" style={{ color: 'var(--pg-muted)' }}>
                    {slab.consumedUnits} u x {(slab.ratePaise / 100).toFixed(2)} INR
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold" style={{ color: 'var(--pg-ink)' }}>
                  {formatInrFromPaise(slab.chargePaise)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
