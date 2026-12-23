'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ProgressExportButtonProps {
  onExport: () => void | Promise<void>;
  label?: string;
  progressLabel?: string;
  doneLabel?: string;
  variant?: 'outline' | 'default' | 'secondary';
  size?: 'sm' | 'default';
  className?: string;
  icon?: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
  ariaLabel?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProgressExportButtonProps['size']>, string> = {
  sm: 'h-8 px-3 text-xs',
  default: 'h-9 px-3.5 text-sm',
};

const VARIANT_CLASSES: Record<NonNullable<ProgressExportButtonProps['variant']>, string> = {
  outline:
    'border border-input bg-background text-foreground hover:bg-accent hover:text-accent-foreground',
  default:
    'border border-transparent bg-primary text-primary-foreground hover:bg-primary/90',
  secondary:
    'border border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80',
};

export function ProgressExportButton({
  onExport,
  label = 'Export CSV',
  progressLabel = 'Exporting',
  doneLabel = 'Exported',
  variant = 'outline',
  size = 'sm',
  className,
  icon: Icon = Download,
  disabled = false,
  ariaLabel,
}: ProgressExportButtonProps) {
  const [phase, setPhase] = useState<'idle' | 'progress' | 'done'>('idle');
  const [percent, setPercent] = useState(0);

  const tickRef = useRef<number | null>(null);
  const resetRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (resetRef.current !== null) {
      window.clearTimeout(resetRef.current);
      resetRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const handleClick = async () => {
    if (disabled || phase === 'progress') return;
    clearTimers();
    setPhase('progress');
    setPercent(18);

    tickRef.current = window.setInterval(() => {
      setPercent((prev) => (prev < 88 ? Math.min(88, prev + 16) : prev));
    }, 65);

    try {
      await Promise.resolve(onExport());
      clearTimers();
      setPercent(100);
      setPhase('done');
      resetRef.current = window.setTimeout(() => {
        setPhase('idle');
        setPercent(0);
      }, 1600);
    } catch {
      clearTimers();
      setPhase('idle');
      setPercent(0);
    }
  };

  const trackClass =
    variant === 'default' ? 'bg-white/25' : 'bg-primary/15 dark:bg-primary/25';

  return (
    <button
      type="button"
      disabled={disabled || phase === 'progress'}
      aria-label={ariaLabel}
      data-export-state={phase}
      onClick={handleClick}
      className={cn(
        'relative inline-flex items-center justify-center gap-1.5 overflow-hidden rounded-md font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-70',
        SIZE_CLASSES[size],
        VARIANT_CLASSES[variant],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-150 ease-out',
          phase === 'done' ? 'bg-emerald-500/20' : trackClass
        )}
        style={{ width: `${percent}%` }}
      />
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {phase === 'progress' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : phase === 'done' ? (
          <Check className="h-3.5 w-3.5 text-emerald-500" />
        ) : (
          <Icon className="h-3.5 w-3.5" />
        )}
        <span className="tabular-nums">
          {phase === 'progress'
            ? `${progressLabel} ${percent}%`
            : phase === 'done'
              ? doneLabel
              : label}
        </span>
      </span>
    </button>
  );
}
