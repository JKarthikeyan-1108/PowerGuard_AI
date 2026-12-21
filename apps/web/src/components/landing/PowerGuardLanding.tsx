import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AndroidLogo,
  ChartLineUp,
  Circuitry,
  Cpu,
  Database,
  Globe,
  Lightning,
  Receipt,
  ShieldCheck,
} from '@phosphor-icons/react/ssr';
import {
  LandingShell,
  MagneticLinkButton,
  RevealBlock,
} from './MotionPrimitives';
import { TariffExplorerIsland } from './TariffExplorerIsland';

const ARCHITECTURE_STEPS = [
  {
    icon: Circuitry,
    verb: 'Measure',
    title: 'Hardware telemetry every five seconds',
    detail:
      'PZEM-004T sensors feed voltage, current, power factor, and cumulative EEPROM kilowatt-hours over TLS-pinned HTTPS with offline retry buffering.',
  },
  {
    icon: ChartLineUp,
    verb: 'Forecast',
    title: 'Bi-monthly pace alerts before slab jumps',
    detail:
      'FastAPI cycle regression projects end-of-cycle demand from recent daily deltas so households curb heavy loads prior to unit 501.',
  },
  {
    icon: Receipt,
    verb: 'Reconcile',
    title: 'Verified TNPDCL ledger settlement',
    detail:
      'Compare official electricity bills against versioned tariff slabs, flag variance in paise precision, and retain full administrative audit trails.',
  },
] as const;

const STAKEHOLDER_QUOTES = [
  {
    quote:
      'Seeing on day thirty-eight that our household was pacing toward 520 units let us shift water pumping off peak and stay safely under 500 kWh.',
    name: 'Aravind Subramanian',
    role: 'Homeowner, Coimbatore Domestic Feeder',
  },
  {
    quote:
      'Preserving hardware EEPROM energy registers across ESP32 reboots removed post-outage meter spikes across all test distribution nodes.',
    name: 'Meenakshi Sundaram',
    role: 'Assistant Executive Engineer, Field Telemetry Unit',
  },
] as const;

const PLATFORM_STACK = [
  { name: 'Supabase', Icon: Database },
  { name: 'Next.js', Icon: Globe },
  { name: 'FastAPI', Icon: Lightning },
  { name: 'Android', Icon: AndroidLogo },
  { name: 'ESP32', Icon: Cpu },
] as const;

export function PowerGuardLanding() {
  return (
    <LandingShell>
      <main>
        {/* 1. Asymmetric Split Hero (Eyebrow #1 of 2 allowed) */}
        <section className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-7xl items-center px-4 pb-16 pt-12 sm:px-6 md:pt-16 lg:px-8">
          <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: 'var(--pg-accent-ink)' }}
              >
                Smart Grid Telemetry
              </p>

              <h1
                className="text-4xl font-bold tracking-tight leading-[1.06] sm:text-5xl lg:text-6xl"
                style={{ color: 'var(--pg-ink)' }}
              >
                Grid truth before the cycle bill lands
              </h1>

              <p
                className="max-w-[46ch] text-base leading-relaxed sm:text-lg"
                style={{ color: 'var(--pg-muted)' }}
              >
                Monitor live PZEM-004T voltage, predict bi-monthly TNPDCL slab shifts, and catch overload events early.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <MagneticLinkButton href="/iot-monitor" label="Open IoT Monitor" />
                <a
                  href="#estimator"
                  className="inline-flex items-center whitespace-nowrap rounded-lg border px-5 py-3 text-sm font-semibold transition-transform active:scale-[0.98]"
                  style={{
                    borderColor: 'var(--pg-border)',
                    backgroundColor: 'var(--pg-surface)',
                    color: 'var(--pg-ink)',
                  }}
                >
                  Test Tariff Calculator
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div
                className="overflow-hidden rounded-xl border"
                style={{
                  borderColor: 'var(--pg-border)',
                  backgroundColor: 'var(--pg-surface)',
                  boxShadow: 'var(--pg-shadow)',
                }}
              >
                <Image
                  src="/images/landing/hero-meter-hardware.jpg"
                  alt="PowerGuard smart energy monitoring unit mounted on a concrete wall"
                  width={1200}
                  height={900}
                  priority
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Platform Stack Bar cleanly under Hero (logos/names only, zero sub-labels) */}
        <section
          aria-label="Core technology stack"
          className="border-y py-8"
          style={{
            borderColor: 'var(--pg-border)',
            backgroundColor: 'var(--pg-surface)',
          }}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
            <span className="text-sm font-medium" style={{ color: 'var(--pg-muted)' }}>
              Built for production telemetry stacks
            </span>
            <ul className="flex flex-wrap items-center gap-8 sm:gap-12">
              {PLATFORM_STACK.map(({ name, Icon }) => (
                <li
                  key={name}
                  className="flex items-center gap-2 text-sm font-semibold"
                  style={{ color: 'var(--pg-ink)' }}
                >
                  <Icon size={20} weight="regular" style={{ color: 'var(--pg-accent-ink)' }} />
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3. Live Functional TNPDCL Estimator Section (Vertical stacked heading, no eyebrow) */}
        <section id="estimator" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
          <RevealBlock className="mb-10 max-w-2xl space-y-3">
            <h2
              className="text-3xl font-bold tracking-tight leading-tight sm:text-4xl"
              style={{ color: 'var(--pg-ink)' }}
            >
              Model your bi-monthly bill live
            </h2>
            <p className="text-base leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
              Run our integer-paise Tamil Nadu LT-IA engine directly in the browser and inspect the slab jump across unit 500.
            </p>
          </RevealBlock>

          <RevealBlock delay={0.08}>
            <TariffExplorerIsland />
          </RevealBlock>
        </section>

        {/* 4. Asymmetric 5-Cell Bento Showcase (Eyebrow #2 of 2 total, 2+3 grid with real photography) */}
        <section
          className="border-y py-16 md:py-24"
          style={{
            borderColor: 'var(--pg-border)',
            backgroundColor: 'var(--pg-surface)',
          }}
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <RevealBlock className="mb-12 max-w-2xl space-y-3">
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: 'var(--pg-accent-ink)' }}
              >
                Grid Intelligence
              </p>
              <h2
                className="text-3xl font-bold tracking-tight leading-tight sm:text-4xl"
                style={{ color: 'var(--pg-ink)' }}
              >
                Hardware verification through official reconciliation
              </h2>
            </RevealBlock>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <RevealBlock
                className="overflow-hidden rounded-xl border md:col-span-7"
                delay={0.04}
                style={{ borderColor: 'var(--pg-border)', backgroundColor: 'var(--pg-bg)' }}
              >
                <div className="flex h-full flex-col">
                  <Image
                    src="/images/landing/grid-substation-dusk.jpg"
                    alt="Modern electrical power substation steel gantries and ceramic insulators at dawn"
                    width={1280}
                    height={720}
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <div className="p-6">
                    <h3 className="text-lg font-semibold" style={{ color: 'var(--pg-ink)' }}>
                      Substation feeder anomaly monitoring
                    </h3>
                    <p className="mt-2 max-w-[54ch] text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
                      Pair transformer branch readings with Isolation Forest scoring and push Supabase Realtime overload alerts within seconds.
                    </p>
                  </div>
                </div>
              </RevealBlock>

              <RevealBlock className="md:col-span-5" delay={0.08}>
                <div
                  className="flex h-full flex-col justify-between rounded-xl border p-6 sm:p-8"
                  style={{
                    borderColor: 'var(--pg-border)',
                    backgroundColor: 'var(--pg-surface-alt)',
                  }}
                >
                  <div className="space-y-4">
                    <div
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg border"
                      style={{
                        borderColor: 'var(--pg-accent-ink)',
                        backgroundColor: 'var(--pg-accent-tint)',
                        color: 'var(--pg-accent-ink)',
                      }}
                    >
                      <ShieldCheck size={22} weight="regular" />
                    </div>
                    <h3 className="text-xl font-semibold" style={{ color: 'var(--pg-ink)' }}>
                      Token-hashed ESP32 security
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
                      Plain device credentials appear once during enrollment while Supabase stores only SHA-256 digests locked behind column-level privileges and pinned TLS.
                    </p>
                  </div>

                  <div
                    className="mt-6 border-t pt-4 font-mono text-xs"
                    style={{ borderColor: 'var(--pg-border)', color: 'var(--pg-ink)' }}
                  >
                    RLS + Column-Revoked Token Hash
                  </div>
                </div>
              </RevealBlock>

              <RevealBlock className="md:col-span-4" delay={0.1}>
                <div
                  className="flex h-full flex-col justify-between rounded-xl border p-6"
                  style={{
                    borderColor: 'var(--pg-border)',
                    backgroundColor: 'var(--pg-bg)',
                  }}
                >
                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold" style={{ color: 'var(--pg-ink)' }}>
                      Cycle pace forecaster
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
                      FastAPI combines 14-day daily usage trends with early-cycle priors while withholding false confidence intervals on short histories.
                    </p>
                  </div>
                  <div className="mt-6 font-mono text-xs font-semibold" style={{ color: 'var(--pg-accent-ink)' }}>
                    FastAPI /api/ai/predict-cycle
                  </div>
                </div>
              </RevealBlock>

              <RevealBlock
                className="overflow-hidden rounded-xl border md:col-span-4"
                delay={0.12}
                style={{ borderColor: 'var(--pg-border)', backgroundColor: 'var(--pg-bg)' }}
              >
                <div className="flex h-full flex-col">
                  <Image
                    src="/images/landing/home-panel-calm.jpg"
                    alt="Minimalist matte distribution breaker panel recessed into a sunlit home utility wall"
                    width={960}
                    height={720}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <div className="flex-1 p-5">
                    <h3 className="text-base font-semibold" style={{ color: 'var(--pg-ink)' }}>
                      Web and native Android parity
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
                      Room-cached Android screens and Next.js SSR billing compute identical paise totals across cycles.
                    </p>
                  </div>
                </div>
              </RevealBlock>

              <RevealBlock className="md:col-span-4" delay={0.14}>
                <div
                  className="flex h-full flex-col justify-between rounded-xl border p-6"
                  style={{
                    borderColor: 'var(--pg-accent-ink)',
                    backgroundColor: 'var(--pg-accent-tint)',
                  }}
                >
                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold" style={{ color: 'var(--pg-ink)' }}>
                      Immutable tariff governance
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
                      Draft, approve, and audit regulatory tariff schedules strictly under verified administrator claims with clear provisional markers.
                    </p>
                  </div>
                  <div className="mt-6 font-mono text-xs font-semibold" style={{ color: 'var(--pg-ink)' }}>
                    Admin Role Gated Schedules
                  </div>
                </div>
              </RevealBlock>
            </div>
          </div>
        </section>

        {/* 5. Three-Column Operational Flow (hairline top rules, no box repetition, verb-led) */}
        <section id="architecture" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
          <RevealBlock className="mb-12 max-w-2xl space-y-3">
            <h2
              className="text-3xl font-bold tracking-tight leading-tight sm:text-4xl"
              style={{ color: 'var(--pg-ink)' }}
            >
              Built from electrical pulse to signed ledger
            </h2>
            <p className="text-base leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
              Every kilowatt-hour travels through continuous hardware validation before touching a monthly forecast or official reconciliation.
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
            {ARCHITECTURE_STEPS.map(({ icon: Icon, verb, title, detail }, idx) => (
              <RevealBlock
                key={verb}
                delay={idx * 0.06}
                className="border-t pt-6"
                style={{ borderColor: 'var(--pg-border)' }}
              >
                <div>
                  <div className="mb-4 flex items-center gap-2.5" style={{ color: 'var(--pg-accent-ink)' }}>
                    <Icon size={20} weight="regular" />
                    <span className="font-mono text-xs font-semibold">
                      {verb}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold" style={{ color: 'var(--pg-ink)' }}>
                    {title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
                    {detail}
                  </p>
                </div>
              </RevealBlock>
            ))}
          </div>
        </section>

        {/* 6. Two-Column Testimonials (<=3 line quotes, no em-dash, proper typographic quotes) */}
        <section
          id="testimonials"
          className="border-t py-16 md:py-24"
          style={{
            borderColor: 'var(--pg-border)',
            backgroundColor: 'var(--pg-surface)',
          }}
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <RevealBlock className="mb-10 max-w-xl">
              <h2
                className="text-3xl font-bold tracking-tight leading-tight sm:text-4xl"
                style={{ color: 'var(--pg-ink)' }}
              >
                Testimonials
              </h2>
            </RevealBlock>

            <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
              {STAKEHOLDER_QUOTES.map((item, idx) => (
                <RevealBlock key={item.name} delay={idx * 0.06}>
                  <blockquote className="space-y-4">
                    <p
                      className="text-lg font-medium leading-relaxed"
                      style={{ color: 'var(--pg-ink)' }}
                    >
                      &ldquo;{item.quote}&rdquo;
                    </p>
                    <footer className="text-sm" style={{ color: 'var(--pg-muted)' }}>
                      <span className="font-semibold" style={{ color: 'var(--pg-ink)' }}>
                        {item.name}
                      </span>
                      {' - '}
                      <span>{item.role}</span>
                    </footer>
                  </blockquote>
                </RevealBlock>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Single Closing CTA Panel */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
          <RevealBlock>
            <div
              className="flex flex-col items-start justify-between gap-8 rounded-xl border p-8 sm:p-12 lg:flex-row lg:items-center"
              style={{
                borderColor: 'var(--pg-border)',
                backgroundColor: 'var(--pg-surface-alt)',
              }}
            >
              <div className="max-w-xl space-y-2.5">
                <h2
                  className="text-2xl font-bold tracking-tight sm:text-3xl"
                  style={{ color: 'var(--pg-ink)' }}
                >
                  Ready to connect your smart meter?
                </h2>
                <p className="text-base leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
                  Provision an ESP32 device token in seconds and stream live telemetry into protected Supabase tables.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <MagneticLinkButton href="/iot-monitor" label="Open IoT Monitor" />
                <Link
                  href="/login"
                  prefetch={false}
                  className="inline-flex items-center whitespace-nowrap rounded-lg border px-5 py-3 text-sm font-semibold transition-transform active:scale-[0.98]"
                  style={{
                    borderColor: 'var(--pg-border)',
                    backgroundColor: 'var(--pg-surface)',
                    color: 'var(--pg-ink)',
                  }}
                >
                  Sign In
                </Link>
              </div>
            </div>
          </RevealBlock>
        </section>
      </main>

      <footer
        className="border-t py-8 text-sm"
        style={{
          borderColor: 'var(--pg-border)',
          color: 'var(--pg-muted)',
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <span>PowerGuard Smart Grid Telemetry Platform</span>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/consumer/billing" prefetch={false} className="hover:underline">
              e-Bill Predictor
            </Link>
            <Link href="/privacy" className="hover:underline">
              Privacy Policy
            </Link>
            <Link href="/account-deletion" className="hover:underline">
              Account Deletion
            </Link>
          </div>
        </div>
      </footer>
    </LandingShell>
  );
}
