'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { KpiCard } from './KpiCard';

interface StatsCardProps {
  title: string;
  value: string | number;
  numericValue?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; label: string };
  iconColor?: string;
  iconBg?: string;
  className?: string;
  delay?: number;
}

export const StatsCard: React.FC<StatsCardProps> = (props) => (
  <KpiCard {...props} />
);
