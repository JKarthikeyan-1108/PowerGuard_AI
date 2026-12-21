import type { Metadata } from 'next';
import { PowerGuardLanding } from '@/components/landing/PowerGuardLanding';

export const metadata: Metadata = {
  title: 'PowerGuard | Smart Grid Telemetry and TNPDCL Bill Forecasting',
  description:
    'Monitor live PZEM-004T hardware telemetry, predict bi-monthly TNPDCL slab shifts, and reconcile official electricity bills.',
};

export default function LandingPage() {
  return <PowerGuardLanding />;
}
