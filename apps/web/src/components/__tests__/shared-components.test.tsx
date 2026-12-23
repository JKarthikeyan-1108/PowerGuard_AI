import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { Zap } from 'lucide-react';
import {
  PageHeader,
  KpiCard,
  ChartCard,
  StatusBadge,
  LoadingState,
  EmptyState,
  ErrorState,
} from '../shared';

describe('Shared UI Components (Phase 2)', () => {
  it('renders PageHeader with title, accent, description, badges, and actions', () => {
    render(
      <PageHeader
        title="Utility Operations"
        accent="Dashboard"
        description="Live grid monitoring"
        badges={<span>ESP32</span>}
        actions={<button type="button">Export</button>}
      />
    );

    expect(screen.getByText(/Utility Operations/i)).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Live grid monitoring')).toBeInTheDocument();
    expect(screen.getByText('ESP32')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('renders KpiCard with animated numeric formatting and trend indicator', () => {
    render(
      <KpiCard
        title="Active Meters"
        value="128"
        numericValue={128}
        suffix=" units"
        icon={Zap}
        trend={{ value: 4.5, label: 'vs last week' }}
        subMetrics={[{ label: 'Voltage', value: '230.5 V' }]}
      />
    );

    expect(screen.getByText('Active Meters')).toBeInTheDocument();
    expect(screen.getByText(/128\s*units/)).toBeInTheDocument();
    expect(screen.getByText('+4.5%')).toBeInTheDocument();
    expect(screen.getByText('230.5 V')).toBeInTheDocument();
  });

  it('renders StatusBadge variants consistently', () => {
    const { rerender } = render(<StatusBadge status="CRITICAL" />);
    expect(screen.getByText('CRITICAL')).toBeInTheDocument();

    rerender(<StatusBadge status="HIGH_RISK" />);
    expect(screen.getByText('HIGH RISK')).toBeInTheDocument();

    rerender(<StatusBadge status="ONLINE" label="System Online" />);
    expect(screen.getByText('System Online')).toBeInTheDocument();
  });

  it('renders ChartCard loading, empty, error, and content states', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <ChartCard title="Load Profile" isLoading>
        <div>ChartBody</div>
      </ChartCard>
    );
    expect(screen.getByRole('status', { name: 'Loading Load Profile' })).toBeInTheDocument();

    rerender(
      <ChartCard title="Load Profile" isEmpty emptyTitle="No load data">
        <div>ChartBody</div>
      </ChartCard>
    );
    expect(screen.getByText('No load data')).toBeInTheDocument();

    rerender(
      <ChartCard title="Load Profile" error={new Error('Timeout')} onRetry={onRetry}>
        <div>ChartBody</div>
      </ChartCard>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Timeout');
    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ChartCard title="Load Profile">
        <div>ChartBody</div>
      </ChartCard>
    );
    expect(screen.getByText('ChartBody')).toBeInTheDocument();
  });

  it('renders LoadingState, EmptyState, and ErrorState standalone', () => {
    render(
      <div>
        <LoadingState variant="cards" count={2} label="Cards loading" />
        <EmptyState title="Empty queue" description="Nothing queued" />
        <ErrorState title="API failed" message="Service unreachable" />
      </div>
    );

    expect(screen.getByRole('status', { name: 'Cards loading' })).toBeInTheDocument();
    expect(screen.getByText('Empty queue')).toBeInTheDocument();
    expect(screen.getByText('Service unreachable')).toBeInTheDocument();
  });
});
