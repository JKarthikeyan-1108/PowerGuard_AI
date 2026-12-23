'use client';

import React, { useMemo, useState } from 'react';
import {
  type ColumnDef,
  type PaginationState,
  type SortingState,
  useTable,
} from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Columns3,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import { type ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import { AnimatedNumber } from '@/components/motion-primitives/animated-number';
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridFeatures,
} from '@/components/reui/data-grid/data-grid';
import { DataGridColumnHeader } from '@/components/reui/data-grid/data-grid-column-header';
import { DataGridColumnVisibility } from '@/components/reui/data-grid/data-grid-column-visibility';
import { DataGridPagination } from '@/components/reui/data-grid/data-grid-pagination';
import { DataGridTable } from '@/components/reui/data-grid/data-grid-table';
import {
  ChartCard,
  EmptyState,
  ErrorState,
  PageHeader,
  StatusBadge,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';

interface TheftAlertRow {
  id: string;
  account: string;
  score: number;
  method: string;
  date: string;
  triageStatus?: 'INVESTIGATING';
}

interface DetectionHistoryDatum extends Record<string, unknown> {
  month: string;
  detected: number;
}

type QueueFilter = 'ALL' | 'CRITICAL' | 'QUEUED';

const DETECTION_CHART_CONFIG = {
  detected: {
    label: 'Anomalies Flagged',
    colors: { light: ['#ef4444'], dark: ['#f87171'] },
  },
} satisfies ChartConfig;

export default function TheftDetectionPage() {
  const [triageState, setTriageState] = useState<
    Record<string, 'INVESTIGATING' | 'DISMISSED'>
  >({});
  const [searchTerm, setSearchTerm] = useState('');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('ALL');
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'score', desc: true },
  ]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });

  const {
    data: anomalies = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<TheftAlertRow[]>({
    queryKey: ['theft-alerts'],
    queryFn: async () => {
      const { data } = await api.get('/analytics/theft-alerts');
      return Array.isArray(data?.data) ? data.data : [];
    },
    refetchInterval: 30000,
    retry: 1,
  });

  const { data: chartData, isLoading: isChartsLoading } = useQuery({
    queryKey: ['utility-charts'],
    queryFn: async () => {
      const { data } = await api.get('/analytics/utility/charts');
      return data?.data;
    },
    refetchInterval: 60000,
    retry: 1,
  });

  const detectionStats: DetectionHistoryDatum[] = useMemo(
    () =>
      Array.isArray(chartData?.theftTrendData)
        ? chartData.theftTrendData
        : [],
    [chartData]
  );

  const visibleAnomalies = useMemo(
    () => anomalies.filter((item) => triageState[item.id] !== 'DISMISSED'),
    [anomalies, triageState]
  );

  const criticalCount = useMemo(
    () => visibleAnomalies.filter((item) => (item.score ?? 0) > 0.9).length,
    [visibleAnomalies]
  );

  const queuedCount = useMemo(
    () =>
      visibleAnomalies.filter((item) => triageState[item.id] === 'INVESTIGATING')
        .length,
    [visibleAnomalies, triageState]
  );

  const filteredAnomalies = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return visibleAnomalies
      .filter((item) => {
        if (queueFilter === 'CRITICAL' && (item.score ?? 0) <= 0.9) return false;
        if (
          queueFilter === 'QUEUED' &&
          triageState[item.id] !== 'INVESTIGATING'
        ) {
          return false;
        }
        if (!query) return true;
        return (
          item.id.toLowerCase().includes(query) ||
          (item.account ?? '').toLowerCase().includes(query) ||
          (item.method ?? '').toLowerCase().includes(query)
        );
      })
      .map((item) => ({
        ...item,
        triageStatus:
          triageState[item.id] === 'INVESTIGATING'
            ? ('INVESTIGATING' as const)
            : undefined,
      }));
  }, [visibleAnomalies, searchTerm, queueFilter, triageState]);

  const handleDispatch = () => {
    toast.success(
      `Field inspection dispatch prepared for ${criticalCount || visibleAnomalies.length} flagged meter(s)`
    );
  };

  const handleInvestigate = React.useCallback((id: string) => {
    setTriageState((prev) => ({ ...prev, [id]: 'INVESTIGATING' }));
    toast.success(`Meter ${id} queued for field inspection`);
  }, []);

  const handleDismiss = React.useCallback((id: string) => {
    setTriageState((prev) => ({ ...prev, [id]: 'DISMISSED' }));
    toast.info(`Alert for meter ${id} dismissed`);
  }, []);

  const columns = useMemo<ColumnDef<DataGridFeatures, TheftAlertRow>[]>(
    () => [
      {
        accessorKey: 'id',
        id: 'id',
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Meter ID" />
        ),
        cell: ({ row }) => {
          const score = row.original.score ?? 0;
          const isQueued = row.original.triageStatus === 'INVESTIGATING';
          return (
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  score > 0.9
                    ? 'bg-destructive'
                    : score > 0.8
                      ? 'bg-amber-500'
                      : 'bg-blue-500'
                }`}
              />
              <span className="font-mono font-medium">{row.original.id}</span>
              {isQueued ? (
                <StatusBadge status="INVESTIGATING" label="Queued" size="sm" />
              ) : null}
            </div>
          );
        },
        size: 210,
      },
      {
        accessorKey: 'account',
        id: 'account',
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Account" />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.account || 'Unlinked Account'}
          </span>
        ),
        size: 180,
      },
      {
        accessorKey: 'score',
        id: 'score',
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="AI Confidence" />
        ),
        cell: ({ row }) => {
          const score = row.original.score ?? 0;
          const pct = Math.min(100, Math.max(0, score * 100));
          const toneBar =
            score > 0.9
              ? 'bg-destructive'
              : score > 0.8
                ? 'bg-amber-500'
                : 'bg-blue-500';
          const toneText =
            score > 0.9
              ? 'text-destructive'
              : score > 0.8
                ? 'text-amber-500'
                : 'text-blue-500';

          return (
            <div className="flex items-center gap-2.5">
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-1.5 rounded-full ${toneBar}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className={`text-xs font-bold tabular-nums ${toneText}`}>
                {pct.toFixed(1)}%
              </span>
            </div>
          );
        },
        size: 165,
      },
      {
        accessorKey: 'method',
        id: 'method',
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Detected Method" />
        ),
        cell: ({ row }) => (
          <Badge
            variant="outline"
            className="bg-background text-foreground text-[10px] uppercase font-normal tracking-wider"
          >
            {row.original.method || 'ISOLATION_FOREST'}
          </Badge>
        ),
        size: 170,
      },
      {
        accessorKey: 'date',
        id: 'date',
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Timestamp" />
        ),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {row.original.date || 'Just now'}
          </span>
        ),
        size: 160,
      },
      {
        id: 'actions',
        header: 'Action',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const id = row.original.id;
          const isQueued = row.original.triageStatus === 'INVESTIGATING';
          return (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => handleInvestigate(id)}
                disabled={isQueued}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                {isQueued ? 'Queued' : 'Inspect'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => handleDismiss(id)}
              >
                <XCircle className="h-3.5 w-3.5" /> Dismiss
              </Button>
            </div>
          );
        },
        size: 190,
      },
    ],
    [handleInvestigate, handleDismiss]
  );

  const table = useTable({
    features: dataGridFeatures,
    data: filteredAnomalies,
    columns,
    getRowId: (row) => row.id,
    state: {
      sorting,
      pagination,
    },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Anomaly & Tamper"
        accent="Inspection"
        description="AI-powered investigation queue for irregular load profiles requiring field inspection."
        actions={
          <StatusBadge
            status="ACTIVE"
            label="AI Engine Active"
            showDot
            pulse
            size="md"
          />
        }
      />

      {isError ? (
        <ErrorState
          compact
          title="Unable to reach theft telemetry API"
          error={error}
          onRetry={() => refetch()}
        />
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-destructive/30 shadow-[0_0_15px_rgba(239,68,68,0.05)] md:col-span-1 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-destructive flex items-center gap-2">
              <ShieldAlert className="h-5 w-5" /> Critical Alerts
            </CardTitle>
            <CardDescription>Immediate inspection advised.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-5xl font-bold text-destructive mb-2">
              <AnimatedNumber value={criticalCount} />
            </div>
            <p className="text-sm text-muted-foreground mb-6">
              Meters flagged with &gt;90% anomaly score requiring verification.
            </p>
            <Button
              variant="destructive"
              className="w-full gap-2"
              onClick={handleDispatch}
            >
              Dispatch Inspectors <ArrowRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>

        <ChartCard
          title="Detection History"
          subtitle="Flagged anomaly alerts YTD"
          className="md:col-span-2"
          isLoading={isChartsLoading}
          isEmpty={detectionStats.length === 0}
          emptyTitle="No detection history recorded"
          emptyDescription="Anomaly trends will populate once meter alerts are analyzed."
        >
          <EvilBarChart
            data={detectionStats}
            config={DETECTION_CHART_CONFIG}
            barRadius={6}
            className="h-[210px] w-full aspect-auto"
          >
            <EvilBarChart.Grid strokeDasharray="3 3" />
            <EvilBarChart.XAxis dataKey="month" />
            <EvilBarChart.YAxis />
            <EvilBarChart.Tooltip variant="frosted-glass" />
            <EvilBarChart.Bar dataKey="detected" variant="gradient" />
          </EvilBarChart>
        </ChartCard>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Active Investigations</CardTitle>
            <CardDescription>
              Meters flagged by Isolation Forest &amp; XGBoost models. Sort,
              filter, or triage detections directly in the grid.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', label: `All (${visibleAnomalies.length})` },
                { key: 'CRITICAL', label: `Critical (${criticalCount})` },
                { key: 'QUEUED', label: `Queued (${queuedCount})` },
              ] as const
            ).map((item) => (
              <Button
                key={item.key}
                type="button"
                size="sm"
                variant={queueFilter === item.key ? 'default' : 'outline'}
                className="h-8 text-xs"
                onClick={() => {
                  setQueueFilter(item.key);
                  setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <DataGridContainer>
            <DataGrid
              table={table}
              recordCount={filteredAnomalies.length}
              isLoading={isLoading}
              tableLayout={{
                rowBorder: true,
                headerBackground: true,
                columnsVisibility: true,
                columnsResizable: false,
                width: 'auto',
              }}
              emptyMessage={
                <EmptyState
                  compact
                  title="No active anomaly alerts"
                  description="All inspected meters match normal Isolation Forest thresholds."
                />
              }
            >
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchTerm}
                      onChange={(event) => {
                        setSearchTerm(event.target.value);
                        setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                      }}
                      placeholder="Search meter ID, account, or method..."
                      className="pl-9 h-9"
                    />
                  </div>
                  <DataGridColumnVisibility
                    table={table}
                    trigger={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 text-xs self-end sm:self-auto"
                      >
                        <Columns3 className="h-3.5 w-3.5" /> Columns
                      </Button>
                    }
                  />
                </div>
                <div className="overflow-x-auto rounded-lg border border-border/60">
                  <DataGridTable />
                </div>
                <DataGridPagination />
              </div>
            </DataGrid>
          </DataGridContainer>
        </CardContent>
      </Card>
    </div>
  );
}
