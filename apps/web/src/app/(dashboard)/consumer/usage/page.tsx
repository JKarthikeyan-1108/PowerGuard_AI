'use client';

import React, { useMemo, useState } from 'react';
import { EvilAreaChart } from '@/components/evilcharts/charts/recharts-area-chart';
import { type ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import {
  ChartCard,
  KpiCard,
  PageHeader,
  TimeRangePill,
  type TimeRangeValue,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { downloadCsv } from '@/lib/utils';
import { Activity, Calendar, Download, TrendingDown, TrendingUp } from 'lucide-react';

interface UsageDatum extends Record<string, unknown> {
  label: string;
  usage: number;
  previous: number;
}

const USAGE_CONFIG = {
  usage: {
    label: 'Current Period (kWh)',
    colors: { light: ['#4f46e5'], dark: ['#818cf8'] },
  },
  previous: {
    label: 'Previous Period (kWh)',
    colors: { light: ['#64748b'], dark: ['#94a3b8'] },
  },
} satisfies ChartConfig;

export default function UsageHistoryPage() {
  const [timeRange, setTimeRange] = useState<TimeRangeValue>('week');

  // Deterministic preview series keyed by period to prevent SSR/CSR mismatches
  const chartData = useMemo<UsageDatum[]>(() => {
    const wave = (idx: number, base: number, amp: number, dec: number) =>
      Number((base + Math.abs(Math.sin(idx * 1.37)) * amp).toFixed(dec));
    switch (timeRange) {
      case 'day':
        return Array.from({ length: 24 }).map((_, i) => ({
          label: `${String(i).padStart(2, '0')}:00`,
          usage: wave(i + 1, 1.1, 2.4, 2),
          previous: wave(i + 5, 1.0, 2.3, 2),
        }));
      case 'week':
        return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => ({
          label: day,
          usage: wave(i + 2, 15, 18, 1),
          previous: wave(i + 6, 14, 17, 1),
        }));
      case 'month':
        return Array.from({ length: 30 }).map((_, i) => ({
          label: `Day ${i + 1}`,
          usage: wave(i + 3, 15, 19, 1),
          previous: wave(i + 9, 15, 18, 1),
        }));
      case 'year':
        return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
          (month, i) => ({
            label: month,
            usage: wave(i + 4, 410, 520, 0),
            previous: wave(i + 11, 395, 500, 0),
          })
        );
    }
  }, [timeRange]);

  const totalUsage = chartData.reduce((acc, curr) => acc + curr.usage, 0);
  const previousUsage = chartData.reduce((acc, curr) => acc + curr.previous, 0);
  const percentChange =
    previousUsage > 0 ? ((totalUsage - previousUsage) / previousUsage) * 100 : 0;

  const handleExportCsv = () => {
    downloadCsv(
      `powerguard-usage-${timeRange}.csv`,
      ['Period', 'Current (kWh)', 'Previous (kWh)'],
      chartData.map((d) => [d.label, d.usage, d.previous])
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usage"
        accent="History"
        description="Analyze your past electricity consumption patterns."
        actions={<TimeRangePill value={timeRange} onChange={setTimeRange} />}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard
          title="Total Consumption"
          value={totalUsage}
          numericValue={totalUsage}
          decimals={1}
          suffix=" kWh"
          subtitle={`For selected ${timeRange}`}
          icon={Activity}
          tone="primary"
          delay={0}
        />
        <KpiCard
          title="Comparison"
          value={previousUsage}
          numericValue={previousUsage}
          decimals={1}
          suffix=" kWh"
          subtitle={`Previous ${timeRange}`}
          icon={Calendar}
          iconBg="bg-muted"
          iconColor="text-muted-foreground"
          delay={1}
        />
        <KpiCard
          title="Difference"
          value={`${percentChange > 0 ? '+' : ''}${percentChange.toFixed(1)}%`}
          numericValue={Math.abs(percentChange)}
          decimals={1}
          prefix={percentChange >= 0 ? '+' : '-'}
          suffix="%"
          subtitle={`${percentChange > 0 ? 'Higher' : 'Lower'} than previous period`}
          icon={percentChange > 0 ? TrendingUp : TrendingDown}
          iconBg={percentChange > 0 ? 'bg-amber-500/10' : 'bg-emerald-500/10'}
          iconColor={percentChange > 0 ? 'text-amber-500' : 'text-emerald-500'}
          tone={percentChange > 0 ? 'warning' : 'success'}
          delay={2}
        />
      </div>

      <ChartCard
        title="Consumption Trend"
        subtitle="Current vs Previous Period (kWh)"
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-2"
            onClick={handleExportCsv}
          >
            <Download className="h-4 w-4" /> Export
          </Button>
        }
      >
        <EvilAreaChart
          data={chartData}
          config={USAGE_CONFIG}
          curveType="monotone"
          className="h-[340px] w-full aspect-auto"
        >
          <EvilAreaChart.Grid strokeDasharray="3 3" />
          <EvilAreaChart.XAxis dataKey="label" />
          <EvilAreaChart.YAxis />
          <EvilAreaChart.Tooltip variant="frosted-glass" />
          <EvilAreaChart.Legend isClickable />
          <EvilAreaChart.Area dataKey="usage" variant="gradient" strokeWidth={2.2} isClickable />
          <EvilAreaChart.Area
            dataKey="previous"
            variant="dotted"
            strokeVariant="dashed"
            strokeWidth={1.8}
            isClickable
          />
        </EvilAreaChart>
      </ChartCard>
    </div>
  );
}
