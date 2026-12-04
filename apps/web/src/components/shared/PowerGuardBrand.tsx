'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface PowerGuardBrandProps {
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  framed?: boolean;
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
}

const SIZES = {
  sm: { box: 'h-9 w-9', img: 26, title: 'text-sm tracking-[0.18em]' },
  md: { box: 'h-12 w-12', img: 36, title: 'text-lg tracking-[0.22em]' },
  lg: { box: 'h-20 w-20', img: 58, title: 'text-base tracking-[0.26em]' },
};

/**
 * Shared PowerGuard plug-and-leaf emblem and wordmark, matching the dark-navy
 * animated splash visual from the Android and web branding assets.
 */
export function PowerGuardBrand({
  size = 'md',
  animated = false,
  framed = true,
  showWordmark = false,
  showTagline = false,
  className,
}: PowerGuardBrandProps) {
  const dim = SIZES[size];

  const mark = (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden',
        framed && 'rounded-2xl border border-white/10 shadow-lg shadow-[#071425]/40',
        dim.box
      )}
      style={framed ? { background: 'linear-gradient(180deg, #081526 0%, #1C2D42 100%)' } : undefined}
    >
      {animated ? (
        <motion.div
          animate={{ opacity: [1, 0.35, 1], scale: [1, 0.94, 1] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
          className="flex items-center justify-center"
        >
          <Image
            src="/powerguard-emblem.png"
            alt="PowerGuard Emblem"
            width={dim.img}
            height={dim.img}
            className="object-contain"
            priority
          />
        </motion.div>
      ) : (
        <Image
          src="/powerguard-emblem.png"
          alt="PowerGuard Emblem"
          width={dim.img}
          height={dim.img}
          className="object-contain"
          priority
        />
      )}
    </div>
  );

  return (
    <div className={cn('inline-flex items-center gap-3', className)}>
      {mark}
      {(showWordmark || showTagline) && (
        <div className="flex flex-col min-w-0">
          {showWordmark && (
            <span className={cn('font-bold uppercase text-white leading-none', dim.title)}>
              POWER<span className="text-[#38BDF8]">GUARD</span>
            </span>
          )}
          {showTagline && (
            <span className="text-[11px] font-medium text-[#20C997] tracking-wide mt-1 truncate">
              Smart Energy. Secure Future.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
