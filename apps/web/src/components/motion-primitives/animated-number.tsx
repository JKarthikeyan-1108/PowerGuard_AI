'use client';

import { useEffect, useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  motion,
  type SpringOptions,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';

export type AnimatedNumberProps = {
  value: number;
  className?: string;
  springOptions?: SpringOptions;
  as?: React.ElementType;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  formatValue?: (val: number) => string;
};

function defaultFormat(val: number, decimals: number, prefix: string, suffix: string): string {
  const safe = Number.isFinite(val) ? val : 0;
  const formatted =
    decimals > 0
      ? safe.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(safe).toLocaleString();
  return `${prefix}${formatted}${suffix}`;
}

export function AnimatedNumber({
  value,
  className,
  springOptions = { bounce: 0, duration: 750 },
  as = 'span',
  decimals = 0,
  prefix = '',
  suffix = '',
  formatValue,
}: AnimatedNumberProps) {
  const prefersReducedMotion = useReducedMotion();

  const MotionComponent = useMemo(
    () => (as === 'span' ? motion.span : motion.create(as)),
    [as]
  );

  const spring = useSpring(value, springOptions);
  const display = useTransform(spring, (current) =>
    formatValue
      ? formatValue(current)
      : defaultFormat(current, decimals, prefix, suffix)
  );

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  if (prefersReducedMotion) {
    const staticText = formatValue
      ? formatValue(value)
      : defaultFormat(value, decimals, prefix, suffix);
    const StaticTag = as;
    return <StaticTag className={cn('tabular-nums', className)}>{staticText}</StaticTag>;
  }

  return (
    <MotionComponent className={cn('tabular-nums', className)}>
      {display}
    </MotionComponent>
  );
}
