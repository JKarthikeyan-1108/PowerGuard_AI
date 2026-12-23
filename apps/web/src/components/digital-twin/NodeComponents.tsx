'use client';

import React from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  AlertTriangle,
  Flame,
  Gauge,
  MapPin,
  ShieldAlert,
  WifiOff,
  Zap,
} from 'lucide-react';
import { StatusBadge } from '@/components/shared';
import { cn } from '@/lib/utils';

export type TransformerVisualState =
  | 'OVERLOAD'
  | 'WARNING'
  | 'OFFLINE'
  | 'ONLINE';

export type MeterVisualState =
  | 'TAMPERED'
  | 'FAULTY'
  | 'OVERLOAD'
  | 'OFFLINE'
  | 'ONLINE';

export function resolveTransformerState(data: {
  loadPercent?: number;
  status?: string;
}): TransformerVisualState {
  const statusUpper = (data.status || '').toUpperCase();
  const load = Number(data.loadPercent ?? 0);
  if (statusUpper === 'INACTIVE' || statusUpper === 'OFFLINE') {
    return 'OFFLINE';
  }
  if (
    statusUpper === 'OVERLOAD' ||
    statusUpper === 'CRITICAL' ||
    statusUpper === 'FAULTY' ||
    load > 90
  ) {
    return 'OVERLOAD';
  }
  if (
    statusUpper === 'WARNING' ||
    statusUpper === 'DEGRADED' ||
    load > 75
  ) {
    return 'WARNING';
  }
  return 'ONLINE';
}

export function resolveMeterState(data: {
  status?: string;
}): MeterVisualState {
  const statusUpper = (data.status || '').toUpperCase();
  if (statusUpper === 'TAMPERED') return 'TAMPERED';
  if (statusUpper === 'FAULTY' || statusUpper === 'CRITICAL') return 'FAULTY';
  if (statusUpper === 'OVERLOAD') return 'OVERLOAD';
  if (statusUpper === 'INACTIVE' || statusUpper === 'OFFLINE') return 'OFFLINE';
  return 'ONLINE';
}

// ── Area Node ───────────────────────────────────────────
export const AreaNode = ({
  data,
  selected,
}: {
  data: any;
  selected?: boolean;
}) => {
  const risk = (data.riskLevel || 'LOW').toUpperCase();
  const isCritical = risk === 'CRITICAL';
  const isHigh = risk === 'HIGH';

  return (
    <div
      className={cn(
        'bg-slate-900/95 border-2 rounded-xl p-3.5 min-w-[205px] shadow-lg transition-all',
        isCritical
          ? 'border-red-500/70 shadow-red-950/50'
          : isHigh
            ? 'border-amber-500/60 shadow-amber-950/40'
            : 'border-indigo-500/40 shadow-slate-950/70',
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-slate-950'
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-2.5 text-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
            <MapPin className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              Feeder Zone
            </p>
            <p className="font-bold text-xs truncate">{data.label}</p>
          </div>
        </div>
        <StatusBadge status={risk} size="sm" />
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800/80">
        <span>Connected Meters</span>
        <span className="font-semibold text-slate-200 tabular-nums">
          {data.meterCount ?? 0}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="w-3 h-3 bg-indigo-500 border-2 border-slate-900"
      />
    </div>
  );
};

// ── Transformer Node ────────────────────────────────────
export const TransformerNode = ({
  data,
  selected,
}: {
  data: any;
  selected?: boolean;
}) => {
  const state = resolveTransformerState(data);
  const load = Number(data.loadPercent ?? 0);

  const frameStyle: Record<TransformerVisualState, string> = {
    OVERLOAD:
      'bg-red-950/90 border-red-500 shadow-red-950/70',
    WARNING:
      'bg-amber-950/80 border-amber-500/80 shadow-amber-950/50',
    OFFLINE:
      'bg-slate-900/70 border-dashed border-slate-600 opacity-75 shadow-none',
    ONLINE:
      'bg-slate-900/95 border-emerald-500/40 shadow-slate-950/70',
  };

  const barStyle: Record<TransformerVisualState, string> = {
    OVERLOAD: 'bg-red-500',
    WARNING: 'bg-amber-500',
    OFFLINE: 'bg-slate-600',
    ONLINE: 'bg-emerald-500',
  };

  return (
    <div
      data-node-state={state}
      className={cn(
        'border-2 rounded-xl p-3.5 min-w-[232px] shadow-lg transition-all',
        frameStyle[state],
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-slate-950'
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="w-3 h-3 bg-indigo-500 border-2 border-slate-900"
      />

      <div className="flex items-start justify-between gap-2 mb-2.5 text-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
              state === 'OVERLOAD'
                ? 'bg-red-500/20 text-red-400 animate-pulse'
                : state === 'WARNING'
                  ? 'bg-amber-500/20 text-amber-400'
                  : state === 'OFFLINE'
                    ? 'bg-slate-800 text-slate-400'
                    : 'bg-blue-500/15 text-blue-400'
            )}
          >
            {state === 'OVERLOAD' ? (
              <Flame className="h-4 w-4" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              Transformer
            </p>
            <p className="font-bold text-xs truncate">{data.label}</p>
          </div>
        </div>
        <StatusBadge
          status={state}
          pulse={state === 'OVERLOAD'}
          size="sm"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-slate-400">Load Utilization</span>
          <span
            className={cn(
              'font-semibold tabular-nums',
              state === 'OVERLOAD'
                ? 'text-red-400'
                : state === 'WARNING'
                  ? 'text-amber-400'
                  : state === 'OFFLINE'
                    ? 'text-slate-400'
                    : 'text-emerald-400'
            )}
          >
            {state === 'OFFLINE' ? '0.0%' : `${load.toFixed(1)}%`}
          </span>
        </div>

        <div className="w-full bg-slate-800/90 rounded-full h-1.5 overflow-hidden">
          <div
            className={cn('h-full transition-all', barStyle[state])}
            style={{
              width: `${state === 'OFFLINE' ? 0 : Math.min(Math.max(load, 0), 100)}%`,
            }}
          />
        </div>

        <div className="flex justify-between text-[11px] text-slate-400 pt-1">
          <span>Rating: {data.capacity ?? 100} kVA</span>
          {data.currentLoad !== undefined ? (
            <span className="tabular-nums text-slate-300">
              {Number(data.currentLoad).toFixed(1)} kW
            </span>
          ) : null}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="w-3 h-3 bg-blue-500 border-2 border-slate-900"
      />
    </div>
  );
};

// ── Meter Node ──────────────────────────────────────────
export const MeterNode = ({
  data,
  selected,
}: {
  data: any;
  selected?: boolean;
}) => {
  const state = resolveMeterState(data);
  const isAlert =
    state === 'TAMPERED' || state === 'FAULTY' || state === 'OVERLOAD';
  const isOffline = state === 'OFFLINE';
  const isFlashing = Boolean(data.recentlyUpdated) && !isOffline;

  return (
    <div
      data-node-state={state}
      className={cn(
        'border-2 rounded-xl p-3 min-w-[196px] shadow-lg transition-all duration-300',
        isFlashing
          ? 'bg-emerald-950/90 border-emerald-400 scale-[1.03] shadow-emerald-900/50'
          : isAlert
            ? 'bg-red-950/90 border-red-500 shadow-red-950/60'
            : isOffline
              ? 'bg-slate-900/60 border-dashed border-slate-700 opacity-75 shadow-none'
              : 'bg-slate-900/95 border-slate-700/90 shadow-slate-950/70',
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-slate-950'
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="w-2.5 h-2.5 bg-blue-500 border-2 border-slate-900"
      />

      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          {state === 'TAMPERED' ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400 animate-pulse" />
          ) : isAlert ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400 animate-pulse" />
          ) : isOffline ? (
            <WifiOff className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <Gauge
              className={cn(
                'h-4 w-4 shrink-0',
                isFlashing ? 'text-emerald-300' : 'text-emerald-500'
              )}
            />
          )}
          <span
            className={cn(
              'font-semibold font-mono text-xs truncate',
              isOffline ? 'text-slate-400' : 'text-slate-100'
            )}
          >
            {data.label}
          </span>
        </div>
      </div>

      <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-slate-800/80">
        <StatusBadge
          status={state}
          pulse={isAlert || isFlashing}
          size="sm"
        />
        {data.currentPower !== undefined ? (
          <span className="text-xs font-semibold tabular-nums text-slate-200">
            {Number(data.currentPower).toFixed(2)} kW
          </span>
        ) : (
          <span className="text-[11px] text-slate-500">-- kW</span>
        )}
      </div>
    </div>
  );
};
