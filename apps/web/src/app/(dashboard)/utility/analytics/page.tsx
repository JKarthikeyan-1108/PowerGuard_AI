'use client';

import React, { useMemo, useState } from 'react';
import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import { EvilPieChart } from '@/components/evilcharts/charts/recharts-pie-chart';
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
import { Activity, Download, ShieldAlert, TrendingDown, Zap } from 'lucide-react';

interface EnergyComparisonDatum extends Record<string, unknown> {
  label: string;
  supplied: number;
  billed: number;
}

interface LossSliceDatum extends Record<string, unknown> {
  categoryKey: string;
  category: string;
  share: number;
}

const BAR_CONFIG = {
  supplied: {
    label: 'Supplied (MWh)',
    colors: { light: ['#4f46e5'], dark: ['#818cf8'] },
  },
  billed: {
    label: 'Billed (MWh)',
    colors: { light: ['#10b981'], dark: ['#34d399'] },
  },
} satisfies ChartConfig;

const PIE_CONFIG: ChartConfig = {
  technical: {
    label: 'Technical Losses',
    colors: { light: ['#4f46e5'], dark: ['#818cf8'] },
  },
  theft: {
    label: 'Non-Technical (Theft)',
    colors: { light: ['#ef4444'], dark: ['#f87171'] },
  },
  admin: {
    label: 'Administrative Errors',
    colors: { light: ['#f59e0b'], dark: ['#fbbf24'] },
  },
};

const RANGE_METRICS: Record<
  TimeRangeValue,
  {
    atcc: number;
    efficiency: number;
    techLoss: number;
    nonTechLoss: number;
    series: EnergyComparisonDatum[];
    breakdown: LossSliceDatum[];
  }
> = {
  day: {
    atcc: 8.9,
    efficiency: 95.1,
    techLoss: 5.9,
    nonTechLoss: 3.0,
    series: [
      { label: '00:00', supplied: 145, billed: 132 },
      { label: '04:00', supplied: 120, billed: 112 },
      { label: '08:00', supplied: 195, billed: 179 },
      { label: '12:00', supplied: 230, billed: 209 },
      { label: '16:00', supplied: 215, billed: 195 },
      { label: '20:00', supplied: 260, billed: 234 },
    ],
    breakdown: [
      { categoryKey: 'technical', category: 'Technical Losses', share: 66 },
      { categoryKey: 'theft', category: 'Non-Technical (Theft)', share: 24 },
      { categoryKey: 'admin', category: 'Administrative Errors', share: 10 },
    ],
  },
  week: {
    atcc: 9.4,
    efficiency: 94.6,
    techLoss: 6.2,
    nonTechLoss: 3.2,
    series: [
      { label: 'Mon', supplied: 980, billed: 888 },
      { label: 'Tue', supplied: 1020, billed: 924 },
      { label: 'Wed', supplied: 1050, billed: 948 },
      { label: 'Thu', supplied: 1010, billed: 917 },
      { label: 'Fri', supplied: 1085, billed: 980 },
      { label: 'Sat', supplied: 1120, billed: 1012 },
      { label: 'Sun', supplied: 960, billed: 874 },
    ],
    breakdown: [
      { categoryKey: 'technical', category: 'Technical Losses', share: 64 },
      { categoryKey: 'theft', category: 'Non-Technical (Theft)', share: 26 },
      { categoryKey: 'admin', category: 'Administrative Errors', share: 10 },
    ],
  },
  month: {
    atcc: 9.6,
    efficiency: 94.4,
    techLoss: 6.4,
    nonTechLoss: 3.2,
    series: [
      { label: 'Wk 1', supplied: 4120, billed: 3730 },
      { label: 'Wk 2', supplied: 4380, billed: 3960 },
      { label: 'Wk 3', supplied: 4510, billed: 4075 },
      { label: 'Wk 4', supplied: 4690, billed: 4235 },
    ],
    breakdown: [
      { categoryKey: 'technical', category: 'Technical Losses', share: 65 },
      { categoryKey: 'theft', category: 'Non-Technical (Theft)', share: 25 },
      { categoryKey: 'admin', category: 'Administrative Errors', share: 10 },
    ],
  },
  year: {
    atcc: 9.8,
    efficiency: 94.2,
    techLoss: 6.5,
    nonTechLoss: 3.3,
    series: [
      { label: 'Jan', supplied: 4200, billed: 3800 },
      { label: 'Feb', supplied: 4100, billed: 3750 },
      { label: 'Mar', supplied: 4500, billed: 4050 },
      { label: 'Apr', supplied: 4800, billed: 4300 },
      { label: 'May', supplied: 5100, billed: 4600 },
      { label: 'Jun', supplied: 5400, billed: 4850 },
      { label: 'Jul', supplied: 5800, billed: 5200 },
    ],
    breakdown: [
      { categoryKey: 'technical', category: 'Technical Losses', share: 65 },
      { categoryKey: 'theft', category: 'Non-Technical (Theft)', share: 25 },
      { categoryKey: 'admin', category: 'Administrative Errors', share: 10 },
    ],
  },
};

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState<TimeRangeValue>('year');
  const activeData = useMemo(() => RANGE_METRICS[timeRange], [timeRange]);

  const handleExportCsv = () => {
    downloadCsv(
      `powerguard-grid-analytics-${timeRange}.csv`,
      ['Period', 'Supplied (MWh)', 'Billed (MWh)'],
      activeData.series.map((d) => [d.label, d.supplied, d.billed])
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Grid"
        accent="Analytics"
        description="High-level KPIs and aggregate grid performance."
        actions={<TimeRangePill value={timeRange} onChange={setTimeRange} />}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Aggregate Grid Loss (ATC&C)"
          value={`${activeData.atcc}%`}
          numericValue={activeData.atcc}
          decimals={1}
          suffix="%"
          subtitle="Aggregate Technical & Commercial"
          icon={Activity}
          iconColor="text-amber-500"
          iconBg="bg-amber-500/10"
          trend={{ value: -1.2, label: `vs last ${timeRange}` }}
          delay={0}
        />
        <KpiCard
          title="Collection Efficiency"
          value={`${activeData.efficiency}%`}
          numericValue={activeData.efficiency}
          decimals={1}
          suffix="%"
          subtitle="Billed vs Collected"
          icon={TrendingDown}
          iconColor="text-emerald-500"
          iconBg="bg-emerald-500/10"
          trend={{ value: 0.5, label: `vs last ${timeRange}` }}
          delay={1}
        />
        <KpiCard
          title="Technical Loss Ratio"
          value={`${activeData.techLoss}%`}
          numericValue={activeData.techLoss}
          decimals={1}
          suffix="%"
          subtitle="Line & transformer losses"
          icon={Zap}
          iconColor="text-indigo-500"
          iconBg="bg-indigo-500/10"
          trend={{ value: 0.2, label: `vs last ${timeRange}` }}
          delay={2}
        />
        <KpiCard
          title="Non-Technical Loss Ratio"
          value={`${activeData.nonTechLoss}%`}
          numericValue={activeData.nonTechLoss}
          decimals={1}
          suffix="%"
          subtitle="Tamper & bypass share"
          icon={ShieldAlert}
          iconColor="text-red-500"
          iconBg="bg-red-500/10"
          trend={{ value: -1.4, label: `vs last ${timeRange}` }}
          delay={3}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard
          title="Supplied vs Billed Energy"
          subtitle="Comparison by period (MWh)"
          className="lg:col-span-2"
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
          <EvilBarChart
            data={activeData.series}
            config={BAR_CONFIG}
            barRadius={6}
            className="h-[340px] w-full aspect-auto"
          >
            <EvilBarChart.Grid strokeDasharray="3 3" />
            <EvilBarChart.XAxis dataKey="label" />
            <EvilBarChart.YAxis />
            <EvilBarChart.Tooltip variant="frosted-glass" />
            <EvilBarChart.Legend isClickable />
            <EvilBarChart.Bar dataKey="supplied" variant="gradient" />
            <EvilBarChart.Bar dataKey="billed" variant="gradient" />
          </EvilBarChart>
        </ChartCard>

        <ChartCard
          title="Loss Breakdown"
          subtitle="Distribution of unaccounted energy"
        >
          <EvilPieChart
            data={activeData.breakdown}
            config={PIE_CONFIG}
            dataKey="share"
            nameKey="categoryKey"
            className="h-[220px] w-full aspect-auto"
          >
            <EvilPieChart.Tooltip variant="frosted-glass" />
            <EvilPieChart.Pie
              innerRadius="54%"
              outerRadius="86%"
              paddingAngle={4}
              cornerRadius={6}
              isClickable
            />
          </EvilPieChart>
          <div className="mt-4 space-y-2.5 border-t border-border/50 pt-4">
            {activeData.breakdown.map((d) => {
              const color = PIE_CONFIG[d.categoryKey]?.colors?.dark?.[0] || '#4f46e5';
              return (
                <div key={d.categoryKey} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    <span className="text-muted-foreground">{d.category}</span>
                  </div>
                  <span className="font-semibold tabular-nums">{d.share}%</span>
                </div>
              );
            })}
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
