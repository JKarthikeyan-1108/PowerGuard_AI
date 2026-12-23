'use client';

import React from 'react';
import Link from 'next/link';
import { PowerGuardBrand } from '@/components/shared/PowerGuardBrand';

export const WaveAuthHeader: React.FC = () => {
  return (
    <header
      className="relative w-full overflow-hidden lg:hidden text-white"
      style={{
        background:
          'linear-gradient(135deg, #071425 0%, #0F4C81 62%, #1D2D42 100%)',
      }}
    >
      {/* Architectural grid texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.22) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />

      <div className="relative z-10 px-5 pt-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <PowerGuardBrand size="sm" animated />
            <span className="text-sm sm:text-base font-bold tracking-[0.12em] sm:tracking-[0.16em] uppercase text-white whitespace-nowrap">
              POWER<span className="text-[#38BDF8]">GUARD</span>
            </span>
          </div>
          <nav
            aria-label="Auth mobile links"
            className="flex items-center gap-2.5 sm:gap-3 text-xs font-medium text-white/80 shrink-0"
          >
            <Link
              href="/login"
              className="whitespace-nowrap hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="whitespace-nowrap hover:text-white transition-colors"
            >
              Register
            </Link>
            <Link
              href="/privacy"
              className="whitespace-nowrap hover:text-white transition-colors"
            >
              Privacy
            </Link>
          </nav>
        </div>

        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#38BDF8]">
            Smart Grid Security
          </p>
          <p className="mt-1 text-lg font-bold tracking-tight text-white">
            Real-time Energy &amp; Theft Shield
          </p>
        </div>
      </div>

      {/* Layered SVG Wave Curve transitioning into light auth panel */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 110"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -bottom-px left-0 h-11 w-full"
      >
        <path
          d="M0,42 C240,98 480,10 760,54 C1040,98 1260,24 1440,56 L1440,110 L0,110 Z"
          fill="rgba(56, 189, 248, 0.18)"
        />
        <path
          d="M0,64 C320,108 620,14 960,68 C1180,102 1320,48 1440,70 L1440,110 L0,110 Z"
          fill="#ffffff"
        />
      </svg>
    </header>
  );
};
