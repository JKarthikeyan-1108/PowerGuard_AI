'use client';

import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export type TimeRangeValue = 'day' | 'week' | 'month' | 'year';

export interface TimeRangeOption<T extends string = TimeRangeValue> {
  value: T;
  label: string;
}

export const DAY_WEEK_MONTH_YEAR_OPTIONS: TimeRangeOption<TimeRangeValue>[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

export interface TimeRangePillProps<T extends string = TimeRangeValue> {
  value: T;
  onChange: (value: T) => void;
  options?: TimeRangeOption<T>[];
  ariaLabel?: string;
  className?: string;
}

export function TimeRangePill<T extends string = TimeRangeValue>({
  value,
  onChange,
  options = DAY_WEEK_MONTH_YEAR_OPTIONS as unknown as TimeRangeOption<T>[],
  ariaLabel = 'Select time range',
  className,
}: TimeRangePillProps<T>) {
  const pillId = useId();
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-xl border border-border/60 bg-muted/50 p-1 backdrop-blur-sm',
        className
      )}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative z-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {active ? (
              <motion.span
                layoutId={`gliding-pill-${pillId}`}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 420, damping: 32 }
                }
                className="absolute inset-0 -z-10 rounded-lg bg-primary shadow-sm"
              />
            ) : null}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
