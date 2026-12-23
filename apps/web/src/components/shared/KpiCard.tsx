'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { AnimatedNumber } from '@/components/motion-primitives/animated-number';
import { cn } from '@/lib/utils';
import { TrendingDown, TrendingUp } from 'lucide-react';

export interface KpiCardProps {
  title: string;
  value: string | number;
  numericValue?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  formatValue?: (val: number) => string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  iconBg?: string;
  iconColor?: string;
  badge?: React.ReactNode;
  statusIcon?: React.ReactNode;
  subMetrics?: Array<{ label: string; value: string; color?: string }>;
  trend?: { value: number; label: string };
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
  loading?: boolean;
  delay?: number;
  className?: string;
}

const TONE_BORDER: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'border-border/60',
  primary: 'border-primary/30',
  success: 'border-emerald-500/30',
  warning: 'border-amber-500/30',
  danger: 'border-destructive/30',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  numericValue,
  prefix = '',
  suffix = '',
  decimals = 0,
  formatValue,
  subtitle,
  icon: Icon,
  iconBg = 'bg-primary/10',
  iconColor = 'text-primary',
  badge,
  statusIcon,
  subMetrics,
  trend,
  tone = 'default',
  loading = false,
  delay = 0,
  className,
}) => {
  if (loading) {
    return <Skeleton className={cn('h-36 rounded-xl', className)} />;
  }

  const parsedNumber =
    typeof numericValue === 'number'
      ? numericValue
      : typeof value === 'number'
        ? value
        : undefined;

  const isPositive = trend && trend.value >= 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: delay * 0.08 }}
    >
      <Card
        className={cn(
          'relative overflow-hidden transition-shadow hover:shadow-md group',
          TONE_BORDER[tone],
          className
        )}
      >
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            {Icon ? (
              <div
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105',
                  iconBg
                )}
              >
                <Icon className={cn('h-5 w-5', iconColor)} />
              </div>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2 shrink-0">
              {badge}
              {statusIcon}
            </div>
          </div>

          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 truncate">
            {title}
          </p>

          <div className="text-2xl font-bold tracking-tight text-foreground">
            {typeof parsedNumber === 'number' && Number.isFinite(parsedNumber) ? (
              <AnimatedNumber
                value={parsedNumber}
                decimals={decimals}
                prefix={prefix}
                suffix={suffix}
                formatValue={formatValue}
              />
            ) : (
              <span>{value}</span>
            )}
          </div>

          {subtitle ? (
            <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}

          {subMetrics && subMetrics.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
              {subMetrics.map((m) => (
                <span key={m.label} className="text-[11px] text-muted-foreground">
                  {m.label}:{' '}
                  <span className={cn('font-semibold text-foreground', m.color)}>
                    {m.value}
                  </span>
                </span>
              ))}
            </div>
          ) : null}

          {trend ? (
            <div className="flex items-center gap-1 mt-2">
              {isPositive ? (
                <TrendingUp className="h-3.5 w-3.5 text-energy-500 shrink-0" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-red-500 shrink-0" />
              )}
              <span
                className={cn(
                  'text-xs font-semibold tabular-nums',
                  isPositive ? 'text-energy-500' : 'text-red-500'
                )}
              >
                {isPositive ? '+' : ''}
                {trend.value}%
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                {trend.label}
              </span>
            </div>
          ) : null}

          <div className={cn('absolute bottom-0 left-0 right-0 h-1 opacity-60', iconBg)} />
        </CardContent>
      </Card>
    </motion.div>
  );
};
