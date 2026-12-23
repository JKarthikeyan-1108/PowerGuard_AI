'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/AsyncStates';
import { cn } from '@/lib/utils';

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
  isLoading?: boolean;
  isEmpty?: boolean;
  error?: unknown;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  loadingHeight?: number;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  children,
  className,
  action,
  isLoading = false,
  isEmpty = false,
  error = null,
  onRetry,
  emptyTitle = 'No chart data yet',
  emptyDescription = 'Metrics will populate as telemetry arrives.',
  loadingHeight = 240,
}) => (
  <Card className={cn('overflow-hidden', className)}>
    <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
      <div className="min-w-0">
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        {subtitle ? (
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </CardHeader>
    <CardContent className="pt-0">
      {isLoading ? (
        <LoadingState variant="chart" height={loadingHeight} label={`Loading ${title}`} />
      ) : error ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : isEmpty ? (
        <EmptyState compact title={emptyTitle} description={emptyDescription} />
      ) : (
        children
      )}
    </CardContent>
  </Card>
);
