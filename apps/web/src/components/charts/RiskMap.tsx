'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type * as GeoJSON from 'geojson';
import type * as MapLibreGL from 'maplibre-gl';
import {
  Map,
  MapClusterLayer,
  MapControls,
  MapPopup,
  type MapRef,
} from '@/components/ui/map';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/AsyncStates';
import { Button } from '@/components/ui/button';
import { LocateFixed } from 'lucide-react';

export const CHENNAI_CENTER: [number, number] = [80.2707, 13.0827];

export type RiskTier = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'NORMAL';

export interface RiskMeterPoint {
  id: string;
  serialNumber: string;
  lat: number;
  lng: number;
  riskTier: RiskTier;
  riskScore: number; // 0..1 probability
  status: string;
  type: 'THEFT_SUSPICION' | 'OVERLOAD_RISK' | 'NORMAL';
  area: string;
  consumerLabel?: string;
}

export interface RawHeatmapEntry {
  id: string;
  lat?: number | null;
  lng?: number | null;
  riskLevel?: string | null;
  probability?: number | null;
}

export interface RawMeterEntry {
  id: string;
  serialNumber?: string;
  status?: string;
  type?: string;
  latitude?: number | null;
  longitude?: number | null;
  consumer?: {
    accountNumber?: string;
    user?: { firstName?: string; lastName?: string };
  } | null;
  transformer?: { name?: string; serialNumber?: string } | null;
}

export const RISK_COLORS: Record<RiskTier, string> = {
  CRITICAL: '#ef4444',
  HIGH: '#f59e0b',
  MODERATE: '#3b82f6',
  NORMAL: '#10b981',
};

const POINT_COLOR_EXPRESSION: MapLibreGL.DataDrivenPropertyValueSpecification<string> = [
  'match',
  ['get', 'riskTier'],
  'CRITICAL',
  RISK_COLORS.CRITICAL,
  'HIGH',
  RISK_COLORS.HIGH,
  'MODERATE',
  RISK_COLORS.MODERATE,
  RISK_COLORS.NORMAL,
];

export function deriveRiskTier(
  riskLevel?: string | null,
  probability?: number | null,
  meterStatus?: string | null
): { tier: RiskTier; score: number } {
  const level = (riskLevel || '').toUpperCase();
  const status = (meterStatus || '').toUpperCase();
  const prob = typeof probability === 'number' && Number.isFinite(probability) ? probability : null;

  if (level === 'CRITICAL' || status === 'TAMPERED' || (prob !== null && prob >= 0.85)) {
    return { tier: 'CRITICAL', score: prob ?? 0.92 };
  }
  if (level === 'HIGH' || status === 'FAULTY' || (prob !== null && prob >= 0.65)) {
    return { tier: 'HIGH', score: prob ?? 0.76 };
  }
  if (level === 'MEDIUM' || level === 'MODERATE' || status === 'OFFLINE' || (prob !== null && prob >= 0.4)) {
    return { tier: 'MODERATE', score: prob ?? 0.52 };
  }
  return { tier: 'NORMAL', score: prob ?? 0.12 };
}

export function mergeHeatmapAndMeters(
  heatmap: RawHeatmapEntry[] = [],
  meters: RawMeterEntry[] = []
): RiskMeterPoint[] {
  const heatmapById = new globalThis.Map<string, RawHeatmapEntry>();
  for (const h of heatmap) {
    if (h?.id) heatmapById.set(h.id, h);
  }

  const seen = new Set<string>();
  const points: RiskMeterPoint[] = [];

  for (const m of meters) {
    if (
      typeof m.latitude !== 'number' ||
      typeof m.longitude !== 'number' ||
      !Number.isFinite(m.latitude) ||
      !Number.isFinite(m.longitude)
    ) {
      continue;
    }

    const heat = heatmapById.get(m.id);
    const { tier, score } = deriveRiskTier(heat?.riskLevel, heat?.probability, m.status);
    const consumerName = m.consumer?.user
      ? `${m.consumer.user.firstName || ''} ${m.consumer.user.lastName || ''}`.trim()
      : '';

    points.push({
      id: m.id,
      serialNumber: m.serialNumber || m.id,
      lat: m.latitude,
      lng: m.longitude,
      riskTier: tier,
      riskScore: score,
      status: m.status || (tier === 'CRITICAL' ? 'TAMPERED' : 'ACTIVE'),
      type:
        tier === 'CRITICAL' || tier === 'HIGH'
          ? 'THEFT_SUSPICION'
          : tier === 'MODERATE'
            ? 'OVERLOAD_RISK'
            : 'NORMAL',
      area: m.transformer?.name || m.consumer?.accountNumber || 'Chennai Grid Sector',
      consumerLabel: consumerName || m.consumer?.accountNumber || undefined,
    });
    seen.add(m.id);
  }

  for (const h of heatmap) {
    if (
      seen.has(h.id) ||
      typeof h.lat !== 'number' ||
      typeof h.lng !== 'number' ||
      !Number.isFinite(h.lat) ||
      !Number.isFinite(h.lng)
    ) {
      continue;
    }
    const { tier, score } = deriveRiskTier(h.riskLevel, h.probability, null);
    points.push({
      id: h.id,
      serialNumber: h.id,
      lat: h.lat,
      lng: h.lng,
      riskTier: tier,
      riskScore: score,
      status: tier === 'CRITICAL' || tier === 'HIGH' ? 'ALERT' : 'ACTIVE',
      type: tier === 'CRITICAL' || tier === 'HIGH' ? 'THEFT_SUSPICION' : 'OVERLOAD_RISK',
      area: 'Chennai Telemetry Node',
    });
  }

  return points;
}

export interface ClusterPointProperties {
  id: string;
  serialNumber: string;
  riskTier: RiskTier;
  riskScore: number;
  status: string;
  type: RiskMeterPoint['type'];
  area: string;
  consumerLabel?: string;
}

export function buildMeterGeoJson(
  points: RiskMeterPoint[]
): GeoJSON.FeatureCollection<GeoJSON.Point, ClusterPointProperties> {
  return {
    type: 'FeatureCollection',
    features: points.map((pt) => ({
      type: 'Feature',
      id: pt.id,
      geometry: {
        type: 'Point',
        coordinates: [pt.lng, pt.lat],
      },
      properties: {
        id: pt.id,
        serialNumber: pt.serialNumber,
        riskTier: pt.riskTier,
        riskScore: pt.riskScore,
        status: pt.status,
        type: pt.type,
        area: pt.area,
        consumerLabel: pt.consumerLabel,
      },
    })),
  };
}

export interface RiskMapProps {
  points?: RiskMeterPoint[];
  selectedPoint?: RiskMeterPoint | null;
  onSelectPoint?: (point: RiskMeterPoint | null) => void;
  showLegend?: boolean;
  isLoading?: boolean;
}

export default function RiskMap({
  points = [],
  selectedPoint = null,
  onSelectPoint,
  showLegend = true,
  isLoading = false,
}: RiskMapProps) {
  const mapRef = useRef<MapRef>(null);
  const [internalSelected, setInternalSelected] = useState<RiskMeterPoint | null>(null);
  const activePoint = selectedPoint ?? internalSelected;

  const geoJsonData = useMemo(() => buildMeterGeoJson(points), [points]);

  useEffect(() => {
    if (!selectedPoint || !mapRef.current) return;
    mapRef.current.flyTo({
      center: [selectedPoint.lng, selectedPoint.lat],
      zoom: 14.5,
      duration: 600,
    });
  }, [selectedPoint]);

  const handleResetChennai = () => {
    mapRef.current?.flyTo({
      center: CHENNAI_CENTER,
      zoom: 11.5,
      duration: 600,
    });
  };

  const handleSetSelected = (pt: RiskMeterPoint | null) => {
    setInternalSelected(pt);
    onSelectPoint?.(pt);
  };

  return (
    <div className="relative h-full w-full min-h-[420px] rounded-xl overflow-hidden bg-muted/20">
      <Map
        ref={mapRef}
        center={CHENNAI_CENTER}
        zoom={11.5}
        maxZoom={18}
        minZoom={3}
      >
        <MapControls position="bottom-right" showZoom showLocate showFullscreen />

        <MapClusterLayer<ClusterPointProperties>
          data={geoJsonData}
          clusterRadius={48}
          clusterMaxZoom={14}
          clusterColors={[RISK_COLORS.MODERATE, RISK_COLORS.HIGH, RISK_COLORS.CRITICAL]}
          clusterThresholds={[3, 8]}
          pointColor={POINT_COLOR_EXPRESSION}
          onPointClick={(feature, coordinates) => {
            const p = feature.properties;
            handleSetSelected({
              id: p.id,
              serialNumber: p.serialNumber,
              lat: coordinates[1],
              lng: coordinates[0],
              riskTier: p.riskTier,
              riskScore: p.riskScore,
              status: p.status,
              type: p.type,
              area: p.area,
              consumerLabel: p.consumerLabel,
            });
          }}
        />

        {activePoint ? (
          <MapPopup
            key={`${activePoint.id}-${activePoint.lng}-${activePoint.lat}`}
            longitude={activePoint.lng}
            latitude={activePoint.lat}
            onClose={() => handleSetSelected(null)}
            closeButton
            focusAfterOpen={false}
          >
            <div className="w-60 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-lg space-y-2">
              <div className="flex items-center justify-between gap-2 pr-4">
                <span className="font-mono text-xs font-bold truncate">
                  {activePoint.serialNumber}
                </span>
                <StatusBadge status={activePoint.riskTier} />
              </div>
              <p className="text-xs text-muted-foreground truncate">{activePoint.area}</p>
              {activePoint.consumerLabel ? (
                <p className="text-[11px] text-muted-foreground truncate">
                  Consumer: <span className="text-foreground font-medium">{activePoint.consumerLabel}</span>
                </p>
              ) : null}
              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border/50">
                <span className="text-muted-foreground">Risk Probability</span>
                <span className="font-semibold tabular-nums">
                  {Math.round(activePoint.riskScore * 100)}%
                </span>
              </div>
              <p className="text-[10px] font-mono text-muted-foreground">
                {activePoint.lat.toFixed(4)}, {activePoint.lng.toFixed(4)}
              </p>
            </div>
          </MapPopup>
        ) : null}
      </Map>

      {/* Chennai Center Quick Action */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleResetChennai}
          className="h-8 gap-1.5 bg-background/90 backdrop-blur border border-border/60 text-xs shadow-sm"
        >
          <LocateFixed className="h-3.5 w-3.5 text-primary" />
          Chennai Grid
        </Button>
      </div>

      {/* Empty Overlay when API returns zero geolocated meters */}
      {!isLoading && points.length === 0 ? (
        <div className="pointer-events-none absolute inset-x-4 bottom-12 sm:bottom-4 sm:left-4 sm:right-auto z-10 max-w-xs">
          <div className="pointer-events-auto rounded-lg border border-border/70 bg-background/90 backdrop-blur p-2.5 shadow-md">
            <EmptyState
              compact
              className="py-3 px-3 border-none bg-transparent"
              title="No geolocated meters in API"
              description="Meters with latitude & longitude from /api/meters or /api/analytics/theft-heatmap appear here."
            />
          </div>
        </div>
      ) : null}

      {/* Risk Legend */}
      {showLegend ? (
        <div className="absolute top-3 right-3 z-10 rounded-lg border border-border/60 bg-background/90 backdrop-blur p-3 shadow-lg">
          <h4 className="text-[11px] font-bold uppercase tracking-wider mb-2 text-foreground">
            Risk Legend
          </h4>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
              <span>Critical (&ge;85%)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" />
              <span>High (65-84%)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#3b82f6]" />
              <span>Moderate (40-64%)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" />
              <span>Normal (&lt;40%)</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
