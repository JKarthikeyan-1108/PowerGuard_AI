'use client';

import React from 'react';
import Link from 'next/link';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

const FAQ_ITEMS = [
  {
    id: 'faq-esp32',
    question: 'How does PowerGuard authenticate telemetry from ESP32 meters?',
    answer:
      'When you provision a device in the dashboard, PowerGuard displays a one-time plaintext token once for flashing and stores only its SHA-256 hash in Postgres. Edge Functions validate x-device-token headers via service role lookup without exposing token hashes.',
  },
  {
    id: 'faq-theft',
    question: 'How quickly are electricity theft and overload events flagged?',
    answer:
      'Every telemetry POST runs instantaneous wattage threshold checks for overload alerts alongside Isolation Forest anomaly scoring, pushing updates to the utility theft queue, risk map, and incident board.',
  },
  {
    id: 'faq-tnpdcl',
    question: 'Does the e-Bill Predictor model Tamil Nadu LT-IA slab jumps?',
    answer:
      'Yes. Both the web calculator and API compute bi-monthly totals in integer paise across all TNPDCL LT-IA slabs, including the unit 500 to 501 schedule jump.',
  },
  {
    id: 'faq-rls',
    question: 'How is consumer telemetry isolated across accounts?',
    answer:
      'PostgreSQL Row-Level Security (RLS) restricts dashboard reads and writes to records matching the authenticated user auth.uid() across devices, power_logs, and alerts.',
  },
] as const;

export default function FAQs() {
  return (
    <section
      id="faqs"
      className="border-t py-16 md:py-24"
      style={{
        borderColor: 'var(--pg-border)',
        backgroundColor: 'var(--pg-bg)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 md:gap-12">
          <div className="space-y-3">
            <h2
              className="max-w-sm text-balance text-3xl font-bold tracking-tight sm:text-4xl"
              style={{ color: 'var(--pg-ink)' }}
            >
              Frequently Asked Questions
            </h2>
            <p className="max-w-md text-sm leading-relaxed" style={{ color: 'var(--pg-muted)' }}>
              Hardware setup, security isolation, and tariff calculation answers for engineering and field teams.
            </p>
          </div>

          <div>
            <Accordion type="single" collapsible className="w-full">
              {FAQ_ITEMS.map((item) => (
                <AccordionItem
                  key={item.id}
                  value={item.id}
                  className="border-dashed"
                >
                  <AccordionTrigger
                    className="cursor-pointer text-left text-base font-medium hover:no-underline"
                    style={{ color: 'var(--pg-ink)' }}
                  >
                    {item.question}
                  </AccordionTrigger>
                  <AccordionContent>
                    <p
                      className="text-sm leading-relaxed"
                      style={{ color: 'var(--pg-muted)' }}
                    >
                      {item.answer}
                    </p>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>

            <p className="mt-6 text-sm" style={{ color: 'var(--pg-muted)' }}>
              Ready to test a live stream? Launch the{' '}
              <Link
                href="/iot-monitor"
                className="font-semibold hover:underline"
                style={{ color: 'var(--pg-accent-ink)' }}
              >
                IoT Monitor console
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
