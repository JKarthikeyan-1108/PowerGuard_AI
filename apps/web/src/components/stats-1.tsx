import React from 'react';

export default function StatsSection() {
  return (
    <section
      aria-label="Platform performance metrics"
      className="border-t py-16 md:py-20"
      style={{
        borderColor: 'var(--pg-border)',
        backgroundColor: 'var(--pg-bg)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-2 md:gap-10">
          <h2
            className="max-w-xl text-balance text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl"
            style={{ color: 'var(--pg-muted)' }}
          >
            <span style={{ color: 'var(--pg-ink)' }}>Verify every feeder.</span>
            <br />
            Catch losses early.
          </h2>
          <div className="flex flex-col gap-12 md:gap-16">
            <p
              className="text-balance text-base leading-relaxed sm:text-lg"
              style={{ color: 'var(--pg-muted)' }}
            >
              PowerGuard turns raw PZEM-004T current and voltage readings into
              sub-minute anomaly detection, predictive TNPDCL cycle projections,
              and auditable dispatch workflows across consumer, utility, and
              admin portals.
            </p>

            <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
              <div
                className="space-y-2 border-t pt-5"
                style={{ borderColor: 'var(--pg-border)' }}
              >
                <div
                  className="text-3xl font-bold tracking-tight sm:text-4xl"
                  style={{ color: 'var(--pg-ink)' }}
                >
                  5s
                </div>
                <p className="text-sm" style={{ color: 'var(--pg-muted)' }}>
                  ESP32 telemetry cadence
                </p>
              </div>
              <div
                className="space-y-2 border-t pt-5"
                style={{ borderColor: 'var(--pg-border)' }}
              >
                <div
                  className="text-3xl font-bold tracking-tight sm:text-4xl"
                  style={{ color: 'var(--pg-ink)' }}
                >
                  96.4%
                </div>
                <p className="text-sm" style={{ color: 'var(--pg-muted)' }}>
                  Bypass &amp; anomaly recall
                </p>
              </div>
              <div
                className="space-y-2 border-t pt-5"
                style={{ borderColor: 'var(--pg-border)' }}
              >
                <div
                  className="text-3xl font-bold tracking-tight sm:text-4xl"
                  style={{ color: 'var(--pg-ink)' }}
                >
                  100%
                </div>
                <p className="text-sm" style={{ color: 'var(--pg-muted)' }}>
                  TNPDCL paise parity
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
