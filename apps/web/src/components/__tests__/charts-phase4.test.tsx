import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { TimeRangePill } from '../shared/TimeRangePill';
import UsageHistoryPage from '@/app/(dashboard)/consumer/usage/page';
import AnalyticsPage from '@/app/(dashboard)/utility/analytics/page';
import DemandForecastPage from '@/app/(dashboard)/utility/forecast/page';

// Recharts ResponsiveContainer relies on ResizeObserver in JSDOM
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

describe('Phase 4 EvilCharts & Gliding TimeRangePill', () => {
  it('switches Day/Week/Month/Year tabs cleanly with aria-selected', () => {
    const onChange = vi.fn();
    render(<TimeRangePill value="week" onChange={onChange} />);

    const dayTab = screen.getByRole('tab', { name: 'Day' });
    const weekTab = screen.getByRole('tab', { name: 'Week' });
    expect(weekTab).toHaveAttribute('aria-selected', 'true');
    expect(dayTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(screen.getByRole('tab', { name: 'Month' }));
    expect(onChange).toHaveBeenCalledWith('month');
  });

  it('renders Consumer Usage with EvilAreaChart and gliding range pill', () => {
    render(<UsageHistoryPage />);
    expect(screen.getByText('Consumption Trend')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Week' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Year' }));
    expect(screen.getByRole('tab', { name: 'Year' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('For selected year')).toBeInTheDocument();
  });

  it('renders Utility Analytics with EvilBarChart, EvilPieChart, and gliding range pill', () => {
    render(<AnalyticsPage />);
    expect(screen.getByText('Supplied vs Billed Energy')).toBeInTheDocument();
    expect(screen.getByText('Loss Breakdown')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Day' }));
    expect(screen.getByRole('tab', { name: 'Day' })).toHaveAttribute('aria-selected', 'true');
  });

  it('renders Utility Demand Forecast with EvilAreaChart and gliding range pill', () => {
    render(<DemandForecastPage />);
    expect(screen.getByText('24-Hour Load Prediction')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Month' }));
    expect(screen.getByText('30-Day Load Prediction')).toBeInTheDocument();
  });
});
