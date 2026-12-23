'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import RiskMap, {
  mergeHeatmapAndMeters,
  type RawHeatmapEntry,
  type RawMeterEntry,
  type RiskMeterPoint,
  type RiskTier,
} from '@/components/charts/RiskMap';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  EmptyState,
  ErrorState,
  KpiCard,
  LoadingState,
  PageHeader,
  StatusBadge,
} from '@/components/shared';
import api from '@/lib/api';
import { Layers, MapPin, ShieldAlert, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

type RiskFilter = 'ALL' | RiskTier;

export default function UtilityHeatmapPage() {
  const [showLegend, setShowLegend] = useState(true);
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL');
  const [selectedPoint, setSelectedPoint] = useState<RiskMeterPoint | null>(null);

  const {
    data: points = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<RiskMeterPoint[]>({
    queryKey: ['utility-risk-map'],
    queryFn: async () => {
      const [heatRes, metersRes] = await Promise.all([
        api.get<{ success: boolean; data: RawHeatmapEntry[] }>('/analytics/theft-heatmap'),
        api.get<{ success: boolean; data: RawMeterEntry[] }>('/meters?limit=100'),
      ]);
      return mergeHeatmapAndMeters(heatRes.data?.data || [], metersRes.data?.data || []);
    },
    refetchInterval: 30000,
    retry: 1,
  });

  const filteredPoints = useMemo(
    () =>
      riskFilter === 'ALL'
        ? points
        : points.filter((p) => p.riskTier === riskFilter),
    [points, riskFilter]
  );

  const criticalCount = useMemo(
    () => points.filter((p) => p.riskTier === 'CRITICAL').length,
    [points]
  );

  const hotspots = useMemo(
    () => [...filteredPoints].sort((a, b) => b.riskScore - a.riskScore).slice(0, 8),
    [filteredPoints]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Risk"
        accent="Heatmap"
        description="Geospatial theft and overload distribution across Chennai meter locations."
        actions={
          <>
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border/60 bg-muted/30 p-1">
              {(['ALL', 'CRITICAL', 'HIGH', 'MODERATE', 'NORMAL'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setRiskFilter(tier)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    riskFilter === tier
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {tier}
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setShowLegend((v) => !v)}
            >
              <Layers className="h-4 w-4" />
              {showLegend ? 'Hide Legend' : 'Map Layers'}
            </Button>
          </>
        }
      />

      {isError ? (
        <ErrorState
          compact
          title="Unable to fetch meter locations from API"
          error={error}
          onRetry={() => refetch()}
        />
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <KpiCard
            title="Critical Zones"
            value={criticalCount}
            numericValue={criticalCount}
            subtitle="Meters flagged at ≥85% risk score"
            icon={ShieldAlert}
            iconBg="bg-red-500/10"
            iconColor="text-red-500"
            tone="danger"
            loading={isLoading}
          />

          <Card className="border-border/60">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">Active Hotspots</CardTitle>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {filteredPoints.length} meters
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0 max-h-[380px] overflow-y-auto scrollbar-thin">
              {isLoading ? (
                <LoadingState variant="table" count={4} label="Loading meter hotspots" />
              ) : hotspots.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    icon={MapPin}
                    title="No hotspots to display"
                    description="Adjust your risk filter or connect meters with GPS coordinates."
                  />
                </div>
              ) : (
                <div className="divide-y divide-border/50">
                  {hotspots.map((spot) => {
                    const isSelected = selectedPoint?.id === spot.id;
                    return (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() => setSelectedPoint(spot)}
                        className={cn(
                          'w-full text-left p-4 hover:bg-muted/40 transition-colors cursor-pointer',
                          isSelected && 'bg-primary/5'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h4 className="font-mono font-semibold text-xs truncate">
                            {spot.serialNumber}
                          </h4>
                          <StatusBadge
                            status={spot.riskTier}
                            label={`${Math.round(spot.riskScore * 100)}%`}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground truncate">{spot.area}</p>
                        <div className="flex items-center text-[11px] text-muted-foreground gap-1.5 mt-1.5">
                          {spot.type === 'THEFT_SUSPICION' ? (
                            <ShieldAlert className="h-3.5 w-3.5 text-red-500 shrink-0" />
                          ) : (
                            <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          )}
                          <span>
                            {spot.type === 'THEFT_SUSPICION'
                              ? 'Theft Risk'
                              : spot.type === 'OVERLOAD_RISK'
                                ? 'Overload Risk'
                                : 'Normal Load'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-3 min-h-[460px] lg:min-h-[560px]">
          <Card className="h-full border-border/60 overflow-hidden p-0">
            <RiskMap
              points={filteredPoints}
              selectedPoint={selectedPoint}
              onSelectPoint={setSelectedPoint}
              showLegend={showLegend}
              isLoading={isLoading}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
