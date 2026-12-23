'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface HoldToConfirmButtonProps {
  onConfirm: () => void | Promise<void>;
  label?: React.ReactNode;
  holdingLabel?: React.ReactNode;
  confirmedLabel?: React.ReactNode;
  holdDurationMs?: number;
  icon?: React.ComponentType<{ className?: string }>;
  variant?: 'destructive' | 'outline' | 'ghost';
  size?: 'sm' | 'default' | 'lg';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<HoldToConfirmButtonProps['size']>, string> = {
  sm: 'h-8 px-2.5 text-xs',
  default: 'h-9 px-3.5 text-sm',
  lg: 'h-11 px-4 text-sm',
};

const VARIANT_CLASSES: Record<NonNullable<HoldToConfirmButtonProps['variant']>, string> = {
  destructive:
    'border border-destructive/40 bg-destructive text-destructive-foreground hover:bg-destructive/90',
  outline:
    'border border-destructive/30 bg-background text-destructive hover:bg-destructive/5 dark:hover:bg-destructive/10',
  ghost:
    'border border-transparent bg-transparent text-destructive hover:bg-destructive/10',
};

export function HoldToConfirmButton({
  onConfirm,
  label = 'Hold to Delete',
  holdingLabel = 'Keep holding...',
  confirmedLabel = 'Deleted',
  holdDurationMs = 1400,
  icon: Icon = Trash2,
  variant = 'outline',
  size = 'sm',
  disabled = false,
  className,
  ariaLabel,
  title,
}: HoldToConfirmButtonProps) {
  const [status, setStatus] = useState<'idle' | 'holding' | 'executing' | 'confirmed'>('idle');
  const [progress, setProgress] = useState(0);

  const timerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const triggerConfirm = useCallback(async () => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearTimers();
    setProgress(100);
    setStatus('executing');
    try {
      await Promise.resolve(onConfirm());
      setStatus('confirmed');
      resetTimerRef.current = window.setTimeout(() => {
        completedRef.current = false;
        setProgress(0);
        setStatus('idle');
      }, 1500);
    } catch {
      completedRef.current = false;
      setProgress(0);
      setStatus('idle');
    }
  }, [clearTimers, onConfirm]);

  const startHold = useCallback(() => {
    if (disabled || status === 'holding' || status === 'executing') return;
    clearTimers();
    completedRef.current = false;
    startTimeRef.current = Date.now();
    setStatus('holding');
    setProgress(4);

    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min(100, Math.round((elapsed / holdDurationMs) * 100));
      setProgress(pct);
      if (elapsed >= holdDurationMs) {
        void triggerConfirm();
      }
    }, 25);
  }, [clearTimers, disabled, holdDurationMs, status, triggerConfirm]);

  const cancelHold = useCallback(() => {
    if (completedRef.current || status !== 'holding') return;
    clearTimers();
    setProgress(0);
    setStatus('idle');
  }, [clearTimers, status]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || event.repeat) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      startHold();
    }
  };

  const handleKeyUp = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      cancelHold();
    }
  };

  const fillClass = variant === 'destructive' ? 'bg-black/25' : 'bg-destructive/15';

  return (
    <button
      type="button"
      disabled={disabled || status === 'executing'}
      aria-label={ariaLabel}
      title={title ?? `Hold ${(holdDurationMs / 1000).toFixed(1)}s to confirm`}
      data-hold-state={status}
      onPointerDown={(e) => {
        if (e.button === 0 || e.pointerType !== 'mouse') startHold();
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onBlur={cancelHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      className={cn(
        'relative inline-flex select-none items-center justify-center gap-1.5 overflow-hidden rounded-md font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40 disabled:pointer-events-none disabled:opacity-50',
        SIZE_CLASSES[size],
        VARIANT_CLASSES[variant],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-75 ease-linear',
          fillClass
        )}
        style={{ width: `${progress}%` }}
      />
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {status === 'executing' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : status === 'confirmed' ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Icon className="h-3.5 w-3.5" />
        )}
        <span>
          {status === 'holding'
            ? holdingLabel
            : status === 'confirmed'
              ? confirmedLabel
              : label}
        </span>
      </span>
    </button>
  );
}
