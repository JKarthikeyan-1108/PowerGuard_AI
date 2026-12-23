'use client';

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

export interface LoadingStateProps {
  variant?: 'cards' | 'chart' | 'table' | 'panel';
  count?: number;
  height?: number;
  label?: string;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  variant = 'panel',
  count = 4,
  height = 240,
  label,
  className,
}) => {
  if (variant === 'cards') {
    return (
      <div
        role="status"
        aria-label={label || 'Loading metrics'}
        className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4', className)}
      >
        {Array.from({ length: count }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-xl" />
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        role="status"
        aria-label={label || 'Loading rows'}
        className={cn('space-y-3 p-4', className)}
      >
        {Array.from({ length: count }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label={label || 'Loading content'}
      className={cn('w-full', className)}
    >
      <Skeleton className="w-full rounded-xl" style={{ height }} />
    </div>
  );
};

export const DashboardSkeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div role="status" aria-label="Loading dashboard" className={cn('space-y-6', className)}>
    <Skeleton className="h-14 w-full rounded-xl" />
    <LoadingState variant="cards" count={4} />
    <LoadingState variant="chart" height={300} />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  </div>
);

export interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title = 'No data available',
  description = 'Telemetry and records will appear here as devices report in.',
  icon: Icon = Inbox,
  action,
  compact = false,
  className,
}) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-border/70 bg-muted/20',
      compact ? 'px-4 py-8' : 'px-6 py-12',
      className
    )}
  >
    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted/60 text-muted-foreground mb-3">
      <Icon className="h-5 w-5" />
    </div>
    <p className="text-sm font-semibold text-foreground">{title}</p>
    {description ? (
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{description}</p>
    ) : null}
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);

export interface ErrorStateProps {
  title?: string;
  message?: string;
  error?: unknown;
  onRetry?: () => void;
  compact?: boolean;
  className?: string;
}

function getErrorText(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Unable to load data',
  message,
  error,
  onRetry,
  compact = false,
  className,
}) => {
  const details =
    message ||
    getErrorText(
      error,
      'The backend service did not respond in time. Ensure the PowerGuard API server is running or retry.'
    );

  const inner = (
    <div
      role="alert"
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/5',
        compact ? 'p-4' : 'p-6',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{details}</p>
        </div>
      </div>
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="shrink-0 gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Try Again
        </Button>
      ) : null}
    </div>
  );

  if (compact) return inner;

  return (
    <Card className="border-destructive/30 bg-transparent shadow-none">
      <CardContent className="p-0">{inner}</CardContent>
    </Card>
  );
};
