'use client';

import React, { useState } from 'react';
import AnimatedStepper, {
  type StepItem,
} from '@/components/smoothui/animated-stepper';
import ExpandableCards, {
  type Card as ExpandableCardItem,
} from '@/components/smoothui/expandable-cards';
import { Button } from '@/components/ui/button';

const WORKFLOW_STEPS: StepItem[] = [
  {
    label: 'Measure',
    description: 'ESP32 + PZEM-004T',
    content: (
      <div
        className="mt-4 rounded-xl border p-5"
        style={{
          borderColor: 'var(--pg-border)',
          backgroundColor: 'var(--pg-surface)',
        }}
      >
        <p className="font-mono text-xs font-semibold" style={{ color: 'var(--pg-accent-ink)' }}>
          POST /functions/v1/ingest-telemetry
        </p>
        <h3 className="mt-1 text-lg font-semibold" style={{ color: 'var(--pg-ink)' }}>
          Hardware telemetry every five seconds
        </h3>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
          PZEM-004T sensors stream voltage, current, and wattage over HTTPS with
          x-device-token authentication matched against SHA-256 hashes in Supabase.
        </p>
      </div>
    ),
  },
  {
    label: 'Detect',
    description: 'Isolation Forest + Rules',
    content: (
      <div
        className="mt-4 rounded-xl border p-5"
        style={{
          borderColor: 'var(--pg-border)',
          backgroundColor: 'var(--pg-surface)',
        }}
      >
        <p className="font-mono text-xs font-semibold" style={{ color: 'var(--pg-accent-ink)' }}>
          Realtime public.alerts trigger
        </p>
        <h3 className="mt-1 text-lg font-semibold" style={{ color: 'var(--pg-ink)' }}>
          Overload &amp; bypass alerts before fault propagation
        </h3>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
          Power readings exceeding device max_wattage insert OVERLOAD records automatically,
          updating the utility theft grid, Chennai cluster map, and admin incident Kanban.
        </p>
      </div>
    ),
  },
  {
    label: 'Reconcile',
    description: 'TNPDCL Ledger',
    content: (
      <div
        className="mt-4 rounded-xl border p-5"
        style={{
          borderColor: 'var(--pg-border)',
          backgroundColor: 'var(--pg-surface)',
        }}
      >
        <p className="font-mono text-xs font-semibold" style={{ color: 'var(--pg-accent-ink)' }}>
          Integer-paise slab schedule
        </p>
        <h3 className="mt-1 text-lg font-semibold" style={{ color: 'var(--pg-ink)' }}>
          Predict bi-monthly slab jumps accurately
        </h3>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
          Consumers monitor live cycle trajectory before unit 501 while utility officers reconcile billed units against feeder supply.
        </p>
      </div>
    ),
  },
];

const SHOWCASE_CARDS: ExpandableCardItem[] = [
  {
    id: 1,
    title: 'ESP32 Edge Meter',
    image: '/images/landing/hero-meter-hardware.jpg',
    content:
      'Streams voltage, current_amps, and power_watts from PZEM-004T hardware with one-time SHA-256 device token auth.',
    author: {
      name: 'PZEM-004T Node',
      role: 'TLS HTTPS Ingestion',
      image: '/images/landing/hero-meter-hardware.jpg',
    },
  },
  {
    id: 2,
    title: 'Feeder Substation',
    image: '/images/landing/grid-substation-dusk.jpg',
    content:
      'Aggregates transformer load utilization and surfaces bypass anomalies across MapLibre spatial risk clusters.',
    author: {
      name: 'Chennai Grid Zone',
      role: 'Isolation Forest Engine',
      image: '/images/landing/grid-substation-dusk.jpg',
    },
  },
  {
    id: 3,
    title: 'Household Breaker',
    image: '/images/landing/home-panel-calm.jpg',
    content:
      'Alerts homeowners before crossing TNPDCL 500-unit bi-monthly tariff tiers with live budget pacing.',
    author: {
      name: 'LT-IA Domestic',
      role: 'e-Bill Predictor',
      image: '/images/landing/home-panel-calm.jpg',
    },
  },
];

export function ArchitectureStepperIsland() {
  const [step, setStep] = useState(0);

  return (
    <div
      className="space-y-4"
      style={
        {
          '--brand': '#059669',
          '--brand-secondary': '#047857',
          '--on-brand': '#ffffff',
          '--primary': '160 84% 39%',
          '--primary-foreground': '0 0% 100%',
        } as React.CSSProperties
      }
    >
      <AnimatedStepper
        currentStep={step}
        onStepChange={setStep}
        steps={WORKFLOW_STEPS}
        variant="horizontal"
      />
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          style={{
            borderColor: 'var(--pg-border)',
            backgroundColor: 'var(--pg-surface)',
            color: 'var(--pg-ink)',
          }}
        >
          Previous Step
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={step === WORKFLOW_STEPS.length - 1}
          onClick={() => setStep((s) => Math.min(WORKFLOW_STEPS.length - 1, s + 1))}
          style={{
            backgroundColor: 'var(--pg-cta-bg)',
            color: 'var(--pg-cta-text)',
          }}
        >
          Next Step
        </Button>
      </div>
    </div>
  );
}

export function FieldShowcaseCardsIsland() {
  const [selectedCard, setSelectedCard] = useState<number | null>(1);

  return (
    <ExpandableCards
      cards={SHOWCASE_CARDS}
      selectedCard={selectedCard}
      onSelect={setSelectedCard}
      className="px-0"
    />
  );
}
