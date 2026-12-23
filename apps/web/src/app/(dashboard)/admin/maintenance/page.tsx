'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDays } from 'date-fns';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarClock,
  Clock,
  Info,
  ShieldCheck,
  User,
  Wrench,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  GanttFeatureItem,
  GanttFeatureList,
  GanttFeatureListGroup,
  GanttHeader,
  GanttProvider,
  GanttSidebar,
  GanttSidebarGroup,
  GanttSidebarItem,
  GanttTimeline,
  GanttToday,
  type GanttFeature,
  type Range,
} from '@/components/kibo-ui/gantt';
import { AnimatedNumber } from '@/components/motion-primitives/animated-number';
import {
  EmptyState,
  ErrorState,
  KpiCard,
  LoadingState,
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
import api from '@/lib/api';

interface RiskAsset {
  id: string;
  transformer?: { name?: string };
  meter?: { serialNumber?: string };
  primaryRiskFactor: string;
  remainingUsefulLife: number;
  failureProbability: number;
}

interface MaintenanceSchedule {
  id: string;
  status: string;
  scheduledDate: string;
  taskDescription: string;
  transformer?: { name?: string };
  meter?: { serialNumber?: string };
  technician?: { firstName?: string; lastName?: string };
}

interface MaintenanceGanttGroup {
  name: string;
  features: Array<GanttFeature & { schedule: MaintenanceSchedule }>;
}

function getScheduleStatusColor(status: string): string {
  const upper = (status || '').toUpperCase();
  if (upper === 'COMPLETED' || upper === 'RESOLVED') return '#10b981';
  if (upper === 'IN_PROGRESS') return '#4f46e5';
  if (upper === 'OVERDUE' || upper === 'CRITICAL') return '#ef4444';
  return '#f59e0b';
}

export default function PredictiveMaintenancePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [ganttRange, setGanttRange] = useState<Range>('daily');
  const ganttWrapperRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<{
    riskiestAssets: RiskAsset[];
    upcomingSchedules: MaintenanceSchedule[];
  } | null>(null);
  const [scheduleOverrides, setScheduleOverrides] = useState<
    Record<string, { startAt: Date; endAt: Date }>
  >({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/maintenance/dashboard');
      setData(res.data?.data ?? { riskiestAssets: [], upcomingSchedules: [] });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const riskiestAssets = data?.riskiestAssets ?? [];
  const upcomingSchedules = data?.upcomingSchedules ?? [];

  const ganttGroups = useMemo<MaintenanceGanttGroup[]>(() => {
    const transformers: MaintenanceGanttGroup['features'] = [];
    const meters: MaintenanceGanttGroup['features'] = [];

    for (const schedule of upcomingSchedules) {
      const override = scheduleOverrides[schedule.id];
      const baseStart = new Date(schedule.scheduledDate || Date.now());
      const startAt = override?.startAt ?? baseStart;
      const endAt = override?.endAt ?? addDays(startAt, 4);
      const label =
        schedule.transformer?.name ||
        schedule.meter?.serialNumber ||
        'System Check';

      const feature: MaintenanceGanttGroup['features'][number] = {
        id: schedule.id,
        name: `${label} · ${schedule.taskDescription}`,
        startAt,
        endAt,
        status: {
          id: schedule.status || 'SCHEDULED',
          name: schedule.status || 'Scheduled',
          color: getScheduleStatusColor(schedule.status),
        },
        schedule,
      };

      if (schedule.transformer?.name) {
        transformers.push(feature);
      } else {
        meters.push(feature);
      }
    }

    const groups: MaintenanceGanttGroup[] = [];
    if (transformers.length) {
      groups.push({ name: 'Substations & Transformers', features: transformers });
    }
    if (meters.length) {
      groups.push({ name: 'Smart Meter Fleet', features: meters });
    }
    return groups;
  }, [upcomingSchedules, scheduleOverrides]);

  const avgRulDays = useMemo(() => {
    if (!riskiestAssets.length) return 0;
    const sum = riskiestAssets.reduce(
      (acc, asset) => acc + (asset.remainingUsefulLife || 0),
      0
    );
    return Math.round(sum / riskiestAssets.length);
  }, [riskiestAssets]);

  useEffect(() => {
    if (loading || ganttGroups.length === 0) return;
    const timerId = window.setTimeout(() => {
      const wrapper = ganttWrapperRef.current;
      if (!wrapper) return;
      const scroller = wrapper.querySelector<HTMLElement>('.gantt');
      const target = wrapper.querySelector<HTMLElement>(
        '[data-gantt-focus="true"]'
      );
      if (!scroller || !target) return;
      const scrollerRect = scroller.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const sidebar = wrapper.querySelector<HTMLElement>(
        '[data-roadmap-ui="gantt-sidebar"]'
      );
      const sidebarW = sidebar?.getBoundingClientRect().width ?? 0;
      const desiredLeft =
        scrollerRect.width > sidebarW + 120 ? sidebarW + 32 : 24;
      const delta = targetRect.left - scrollerRect.left - desiredLeft;
      if (Math.abs(delta) > 12) {
        scroller.scrollLeft = Math.max(0, scroller.scrollLeft + delta);
      }
    }, 60);
    return () => window.clearTimeout(timerId);
  }, [loading, ganttRange, ganttGroups]);

  const handleMoveSchedule = (
    id: string,
    startDate: Date,
    endDate: Date | null
  ) => {
    const resolvedEnd = endDate ?? addDays(startDate, 4);
    setScheduleOverrides((prev) => ({
      ...prev,
      [id]: { startAt: startDate, endAt: resolvedEnd },
    }));
    toast.success(
      `Rescheduled window to ${startDate.toLocaleDateString()} – ${resolvedEnd.toLocaleDateString()}`
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Predictive Maintenance"
          description="AI-driven asset health monitoring and maintenance timeline."
        />
        <LoadingState variant="cards" count={3} label="Running assessment" />
        <LoadingState variant="chart" height={320} label="Loading schedule timeline" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Predictive"
        accent="Maintenance"
        description="AI-driven asset health monitoring and interactive Gantt maintenance scheduling."
        actions={
          <Button
            type="button"
            onClick={fetchData}
            variant="outline"
            size="sm"
            className="gap-2"
          >
            <Wrench className="h-4 w-4" />
            Run Assessment
          </Button>
        }
      />

      {error ? (
        <ErrorState
          compact
          title="Unable to load maintenance diagnostics"
          error={error}
          onRetry={fetchData}
        />
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Assets at Risk"
          value={riskiestAssets.length}
          numericValue={riskiestAssets.length}
          icon={AlertTriangle}
          iconColor="text-amber-500"
          iconBg="bg-amber-500/10"
          subtitle="High wear or thermal anomalies"
          delay={0}
        />
        <KpiCard
          title="Scheduled Tasks"
          value={upcomingSchedules.length}
          numericValue={upcomingSchedules.length}
          icon={CalendarClock}
          iconColor="text-indigo-500"
          iconBg="bg-indigo-500/10"
          subtitle="Active maintenance windows"
          delay={1}
        />
        <KpiCard
          title="Avg Remaining Life"
          value={`${avgRulDays} d`}
          numericValue={avgRulDays}
          suffix=" d"
          icon={ShieldCheck}
          iconColor="text-emerald-500"
          iconBg="bg-emerald-500/10"
          subtitle="Estimated across monitored assets"
          delay={2}
        />
      </div>

      {/* ── Kibo UI Gantt Maintenance Schedule ────────────── */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-indigo-500" />
              Maintenance Timeline (Gantt)
            </CardTitle>
            <CardDescription>
              Drag schedule bars to adjust maintenance windows across assets.
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5">
            {(['daily', 'monthly', 'quarterly'] as const).map((rangeOption) => (
              <Button
                key={rangeOption}
                type="button"
                size="sm"
                variant={ganttRange === rangeOption ? 'default' : 'outline'}
                className="h-8 text-xs capitalize"
                onClick={() => setGanttRange(rangeOption)}
              >
                {rangeOption}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {upcomingSchedules.length === 0 ? (
            <EmptyState
              compact
              title="No scheduled maintenance"
              description="Run an assessment or click Schedule Fix on an at-risk asset to add windows."
            />
          ) : (
            <div className="space-y-4">
              <div
                ref={ganttWrapperRef}
                className="w-full overflow-hidden rounded-xl border border-border/60"
              >
                <GanttProvider
                  range={ganttRange}
                  zoom={100}
                  className="min-h-[260px] max-h-[420px] bg-card"
                >
                  <GanttSidebar className="bg-background/95">
                    {ganttGroups.map((group) => (
                      <GanttSidebarGroup key={group.name} name={group.name}>
                        {group.features.map((feature) => (
                          <GanttSidebarItem
                            key={feature.id}
                            feature={feature}
                            onSelectItem={() =>
                              toast.info(
                                `${feature.name} — ${feature.schedule.technician ? `${feature.schedule.technician.firstName} ${feature.schedule.technician.lastName}` : 'Unassigned'}`
                              )
                            }
                          />
                        ))}
                      </GanttSidebarGroup>
                    ))}
                  </GanttSidebar>

                  <GanttTimeline>
                    <GanttHeader />
                    <GanttFeatureList>
                      {ganttGroups.map((group, groupIndex) => (
                        <GanttFeatureListGroup key={group.name}>
                          {group.features.map((feature, featureIndex) => (
                            <div
                              key={feature.id}
                              className="relative"
                              style={{ height: 'var(--gantt-row-height)' }}
                            >
                              <GanttFeatureItem
                                {...feature}
                                onMove={handleMoveSchedule}
                              >
                                <span
                                  data-gantt-focus={
                                    groupIndex === 0 && featureIndex === 0
                                      ? 'true'
                                      : undefined
                                  }
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: feature.status.color }}
                                />
                                <p className="flex-1 truncate text-xs font-medium">
                                  {feature.name}
                                </p>
                              </GanttFeatureItem>
                            </div>
                          ))}
                        </GanttFeatureListGroup>
                      ))}
                    </GanttFeatureList>
                    <GanttToday className="bg-primary text-primary-foreground" />
                  </GanttTimeline>
                </GanttProvider>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* ── Riskiest Assets (Left Column) ──────────────── */}
        <div className="xl:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-orange-500" />
                Critical Assets at Risk
              </CardTitle>
              <CardDescription>
                Transformers and Meters with high failure probability.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {riskiestAssets.length === 0 ? (
                <EmptyState
                  compact
                  title="No assets currently at risk"
                  description="Monitored transformers and smart meters are operating within safe parameters."
                />
              ) : (
                <div className="space-y-4">
                  {riskiestAssets.map((asset, i) => {
                    const isCritical = asset.failureProbability > 0.8;
                    const assetName =
                      asset.transformer?.name ||
                      asset.meter?.serialNumber ||
                      'Unknown Asset';
                    return (
                      <motion.div
                        key={asset.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-lg border-2 ${
                          isCritical
                            ? 'border-red-500/30 bg-red-500/5'
                            : 'border-orange-500/30 bg-orange-500/5'
                        }`}
                      >
                        <div className="flex items-center gap-4 mb-3 sm:mb-0">
                          <div
                            className={`p-2.5 rounded-full ${
                              isCritical ? 'bg-red-500/20' : 'bg-orange-500/20'
                            }`}
                          >
                            <Zap
                              className={`h-5 w-5 ${
                                isCritical ? 'text-red-500' : 'text-orange-500'
                              }`}
                            />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-semibold text-sm">
                                {assetName}
                              </h4>
                              <Badge
                                variant="outline"
                                className={
                                  isCritical
                                    ? 'text-red-500 border-red-500/30'
                                    : 'text-orange-500 border-orange-500/30'
                                }
                              >
                                {asset.transformer ? 'Transformer' : 'Meter'}
                              </Badge>
                            </div>
                            <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                              <Info className="h-3 w-3" />
                              {asset.primaryRiskFactor}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-6">
                          <div className="text-center">
                            <div className="text-xl font-bold text-foreground">
                              <AnimatedNumber
                                value={asset.remainingUsefulLife}
                              />
                            </div>
                            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                              Days Left
                            </div>
                          </div>
                          <div className="text-center">
                            <div
                              className={`text-xl font-bold ${
                                isCritical ? 'text-red-500' : 'text-orange-500'
                              }`}
                            >
                              {(asset.failureProbability * 100).toFixed(1)}%
                            </div>
                            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                              Fail Prob
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={isCritical ? 'destructive' : 'secondary'}
                            className="h-8"
                            onClick={() =>
                              toast.success(
                                `Maintenance work order queued for ${assetName}`
                              )
                            }
                          >
                            Schedule Fix
                          </Button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── Upcoming Schedules Summary (Right Column) ──── */}
        <div className="space-y-4">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Clock className="h-5 w-5 text-indigo-500" />
                Upcoming Crews
              </CardTitle>
            </CardHeader>
            <CardContent>
              {upcomingSchedules.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No scheduled maintenance.
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingSchedules.map((schedule) => (
                    <div
                      key={schedule.id}
                      className="p-3 rounded-lg border border-border bg-card/50"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <StatusBadge
                          status={schedule.status || 'SCHEDULED'}
                          size="sm"
                        />
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {new Date(schedule.scheduledDate).toLocaleDateString()}
                        </div>
                      </div>

                      <h5 className="text-sm font-semibold mb-1">
                        {schedule.transformer?.name ||
                          schedule.meter?.serialNumber ||
                          'System Check'}
                      </h5>
                      <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
                        {schedule.taskDescription}
                      </p>

                      <div className="flex justify-between items-center mt-2 pt-2 border-t border-border/50">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <User className="h-3 w-3" />
                          {schedule.technician
                            ? `${schedule.technician.firstName} ${schedule.technician.lastName}`
                            : 'Unassigned'}
                        </div>
                        {!schedule.technician ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 text-[10px] text-indigo-500 hover:text-indigo-400"
                            onClick={() =>
                              toast.success(
                                `Technician assignment opened for ${schedule.transformer?.name || schedule.meter?.serialNumber || schedule.id}`
                              )
                            }
                          >
                            Assign
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
