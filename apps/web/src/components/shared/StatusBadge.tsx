'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const STATUS_MAP: Record<string, { tone: StatusTone; defaultLabel?: string }> = {
  ONLINE: { tone: 'success' },
  ACTIVE: { tone: 'success' },
  HEALTHY: { tone: 'success' },
  SAFE: { tone: 'success' },
  NORMAL: { tone: 'success' },
  VALID: { tone: 'success' },
  RESOLVED: { tone: 'success' },
  VERIFIED: { tone: 'success' },
  APPROVED: { tone: 'success' },
  COMPLETED: { tone: 'success' },

  WARNING: { tone: 'warning' },
  SUSPICIOUS: { tone: 'warning' },
  HIGH: { tone: 'warning' },
  INVESTIGATING: { tone: 'warning' },
  PENDING: { tone: 'warning' },
  MEDIUM: { tone: 'warning' },
  MODERATE: { tone: 'warning' },
  DEGRADED: { tone: 'warning' },
  SCHEDULED: { tone: 'warning' },

  CRITICAL: { tone: 'danger' },
  HIGH_RISK: { tone: 'danger', defaultLabel: 'HIGH RISK' },
  TAMPERED: { tone: 'danger' },
  FAULTY: { tone: 'danger' },
  OVERLOAD: { tone: 'danger' },
  OFFLINE: { tone: 'danger' },
  DOWN: { tone: 'danger' },
  ERROR: { tone: 'danger' },
  SUSPENDED: { tone: 'danger' },

  CONFIRMED: { tone: 'info' },
  OPEN: { tone: 'info' },
  IN_PROGRESS: { tone: 'info', defaultLabel: 'IN PROGRESS' },
  INFO: { tone: 'info' },

  DISMISSED: { tone: 'neutral' },
  IDLE: { tone: 'neutral' },
  UNKNOWN: { tone: 'neutral' },
};

const TONE_CLASSES: Record<StatusTone, { badge: string; dot: string }> = {
  success: {
    badge:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    dot: 'bg-emerald-500',
  },
  warning: {
    badge:
      'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    dot: 'bg-amber-500',
  },
  danger: {
    badge: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25',
    dot: 'bg-red-500',
  },
  info: {
    badge:
      'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/25',
    dot: 'bg-blue-500',
  },
  neutral: {
    badge: 'bg-muted text-muted-foreground border-border/60',
    dot: 'bg-muted-foreground',
  },
};

export interface StatusBadgeProps {
  status: string;
  label?: string;
  tone?: StatusTone;
  showDot?: boolean;
  pulse?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  tone,
  showDot = true,
  pulse = false,
  size = 'sm',
  className,
}) => {
  const key = status.trim().toUpperCase().replace(/[\s-]+/g, '_');
  const resolved = STATUS_MAP[key] || { tone: 'neutral' as StatusTone };
  const styles = TONE_CLASSES[tone || resolved.tone];
  const displayLabel = label ?? resolved.defaultLabel ?? status.replace(/_/g, ' ');

  return (
    <Badge
      variant="outline"
      className={cn(
        'gap-1.5 font-semibold tracking-wide',
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs',
        styles.badge,
        className
      )}
    >
      {showDot ? (
        <span
          aria-hidden="true"
          className={cn(
            'h-1.5 w-1.5 rounded-full shrink-0',
            styles.dot,
            pulse && 'animate-pulse'
          )}
        />
      ) : null}
      <span>{displayLabel}</span>
    </Badge>
  );
};
