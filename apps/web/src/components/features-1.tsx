import React from 'react';
import { Bell, Cpu, LineChart, ShieldCheck } from 'lucide-react';

const CAPABILITIES = [
  {
    icon: ShieldCheck,
    title: 'Tamper detection.',
    detail: 'Isolation Forest flags neutral bypass and CT drift automatically.',
  },
  {
    icon: Bell,
    title: 'Live overload alerts.',
    detail: 'Supabase Realtime streams instant high-wattage warnings to operators.',
  },
  {
    icon: LineChart,
    title: 'Cycle pace forecasting.',
    detail: 'Warn households before crossing the TNPDCL 500-unit slab cliff.',
  },
  {
    icon: Cpu,
    title: 'Hashed device auth.',
    detail: 'SHA-256 token digests verify every ESP32 POST packet cleanly.',
  },
] as const;

export default function Features() {
  return (
    <section
      aria-label="Platform capabilities strip"
      className="border-t py-14 md:py-16"
      style={{
        borderColor: 'var(--pg-border)',
        backgroundColor: 'var(--pg-surface)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITIES.map(({ icon: Icon, title, detail }) => (
            <p
              key={title}
              className="text-sm leading-relaxed"
              style={{ color: 'var(--pg-muted)' }}
            >
              <span
                className="font-semibold"
                style={{ color: 'var(--pg-ink)' }}
              >
                <Icon
                  className="mr-1.5 inline size-4 -translate-y-0.5"
                  style={{ color: 'var(--pg-accent-ink)' }}
                />
                {title}
              </span>{' '}
              {detail}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
