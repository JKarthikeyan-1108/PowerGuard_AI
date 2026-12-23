'use client';

import React, { useMemo, useState } from 'react';
import { EvilAreaChart } from '@/components/evilcharts/charts/recharts-area-chart';
import { type ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import {
  ChartCard,
  KpiCard,
  PageHeader,
  StatusBadge,
  TimeRangePill,
  type TimeRangeValue,
} from '@/components/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CloudRain, Sun, Thermometer, TrendingUp, Wind } from 'lucide-react';

interface ForecastDatum extends Record<string, unknown> {
  label: string;
  demand: number;
  upperBound: number;
  lowerBound: number;
}

const FORECAST_CONFIG = {
  upperBound: {
    label: 'Upper 90% CI (MW)',
    colors: { light: ['#6366f1'], dark: ['#818cf8'] },
  },
  demand: {
    label: 'Predicted Load (MW)',
    colors: { light: ['#10b981'], dark: ['#34d399'] },
  },
  lowerBound: {
    label: 'Lower 90% CI (MW)',
    colors: { light: ['#64748b'], dark: ['#94a3b8'] },
  },
} satisfies ChartConfig;

const HORIZON_LABEL: Record<TimeRangeValue, string> = {
  day: '24-Hour Load Prediction',
  week: '7-Day Load Prediction',
  month: '30-Day Load Prediction',
  year: '12-Month Load Prediction',
};

export default function DemandForecastPage() {
  const [timeRange, setTimeRange] = useState<TimeRangeValue>('day');

  const forecastData = useMemo<ForecastDatum[]>(() => {
    const wave = (idx: number, base: number, amp: number) =>
      base + Math.sin(idx * 0.65) * amp + Math.cos(idx * 0.28) * (amp * 0.35);

    if (timeRange === 'day') {
      return Array.from({ length: 24 }).map((_, i) => {
        const multiplier = i > 17 && i < 22 ? 2.15 : i > 8 && i <= 17 ? 1.48 : i < 6 ? 0.68 : 1.05;
        const predicted = Math.round(1050 * multiplier + wave(i, 0, 70));
        return {
          label: `${String(i).padStart(2, '0')}:00`,
          demand: predicted,
          upperBound: Math.round(predicted * 1.1),
          lowerBound: Math.round(predicted * 0.9),
        };
      });
    }

    if (timeRange === 'week') {
      return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => {
        const predicted = Math.round(wave(i + 1, 1850, 260));
        return {
          label: day,
          demand: predicted,
          upperBound: Math.round(predicted * 1.09),
          lowerBound: Math.round(predicted * 0.91),
        };
      });
    }

    if (timeRange === 'month') {
      return Array.from({ length: 30 }).map((_, i) => {
        const predicted = Math.round(wave(i + 2, 1920, 310));
        return {
          label: `Day ${i + 1}`,
          demand: predicted,
          upperBound: Math.round(predicted * 1.12),
          lowerBound: Math.round(predicted * 0.88),
        };
      });
    }

    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
      (month, i) => {
        const predicted = Math.round(wave(i + 3, 2100, 420));
        return {
          label: month,
          demand: predicted,
          upperBound: Math.round(predicted * 1.12),
          lowerBound: Math.round(predicted * 0.88),
        };
      }
    );
  }, [timeRange]);

  const peakMw = useMemo(
    () => Math.max(...forecastData.map((d) => d.demand)),
    [forecastData]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Demand"
        accent="Forecast"
        description="LSTM-powered predictive load horizon across Chennai grid feeders."
        badges={<StatusBadge status="ACTIVE" label="LSTM_v2.4 Active" pulse />}
        actions={<TimeRangePill value={timeRange} onChange={setTimeRange} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <ChartCard
          title={HORIZON_LABEL[timeRange]}
          subtitle="Predicted demand (MW) with 90% confidence interval"
          className="lg:col-span-3"
        >
          <EvilAreaChart
            data={forecastData}
            config={FORECAST_CONFIG}
            curveType="monotone"
            className="h-[380px] w-full aspect-auto"
          >
            <EvilAreaChart.Grid strokeDasharray="3 3" />
            <EvilAreaChart.XAxis dataKey="label" />
            <EvilAreaChart.YAxis />
            <EvilAreaChart.Tooltip variant="frosted-glass" />
            <EvilAreaChart.Legend isClickable />
            <EvilAreaChart.Area dataKey="upperBound" variant="dotted" strokeVariant="dashed" strokeWidth={1.5} />
            <EvilAreaChart.Area dataKey="demand" variant="gradient" strokeWidth={2.4} isClickable />
            <EvilAreaChart.Area dataKey="lowerBound" variant="dotted" strokeVariant="dashed" strokeWidth={1.5} />
          </EvilAreaChart>
        </ChartCard>

        <div className="space-y-6 flex flex-col">
          <KpiCard
            title="Predicted Peak"
            value={peakMw}
            numericValue={peakMw}
            suffix=" MW"
            subtitle="Expected 7:00 PM peak window"
            icon={TrendingUp}
            tone="primary"
            trend={{ value: 12, label: `for ${timeRange} horizon` }}
          />

          <Card className="border-border/60">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground flex items-center justify-between">
                Weather Context
                <CloudRain className="h-4 w-4 text-blue-500" />
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Thermometer className="h-4 w-4 text-amber-500" /> Temperature
                </div>
                <span className="font-medium">32°C (High)</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Sun className="h-4 w-4 text-yellow-500" /> Humidity
                </div>
                <span className="font-medium">78%</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Wind className="h-4 w-4 text-slate-400" /> Wind Speed
                </div>
                <span className="font-medium">12 km/h</span>
              </div>

              <div className="pt-4 border-t border-border/50">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  High humidity and ambient evening temperature weight peak HVAC load across feeder sectors.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
