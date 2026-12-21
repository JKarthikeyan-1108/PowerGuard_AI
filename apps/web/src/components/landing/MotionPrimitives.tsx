'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import {
  ArrowRight,
  List,
  Moon,
  Sun,
  X,
} from '@phosphor-icons/react';

type ThemeMode = 'light' | 'dark';

export function LandingShell({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem('pg-landing-theme');
    if (saved === 'light' || saved === 'dark') {
      setTheme(saved);
      return;
    }
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(prefersDark ? 'dark' : 'light');
  }, []);

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    window.localStorage.setItem('pg-landing-theme', next);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="pg-landing min-h-[100dvh] transition-colors duration-200"
        data-pg-theme={theme}
      >
        <header
          className="sticky top-0 z-40 h-16 border-b backdrop-blur-md"
          style={{
            borderColor: 'var(--pg-border)',
            backgroundColor:
              theme === 'dark' ? 'rgba(13, 17, 16, 0.86)' : 'rgba(244, 246, 245, 0.88)',
          }}
        >
          <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <Link
              href="/"
              className="flex items-center gap-2.5 whitespace-nowrap font-semibold tracking-tight"
              style={{ color: 'var(--pg-ink)' }}
            >
              <Image
                src="/powerguard-emblem.png"
                alt="PowerGuard mark"
                width={28}
                height={28}
                className="rounded-lg"
                priority
              />
              <span className="text-base font-bold tracking-tight">PowerGuard</span>
            </Link>

            <nav
              aria-label="Primary sections"
              className="hidden items-center gap-8 text-sm font-medium md:flex"
              style={{ color: 'var(--pg-muted)' }}
            >
              <a
                href="#estimator"
                className="whitespace-nowrap transition-colors hover:opacity-80"
                style={{ color: 'var(--pg-ink)' }}
              >
                Tariff Calculator
              </a>
              <a
                href="#architecture"
                className="whitespace-nowrap transition-colors hover:opacity-80"
                style={{ color: 'var(--pg-ink)' }}
              >
                Architecture
              </a>
              <a
                href="#testimonials"
                className="whitespace-nowrap transition-colors hover:opacity-80"
                style={{ color: 'var(--pg-ink)' }}
              >
                Testimonials
              </a>
            </nav>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-transform active:scale-[0.98]"
                style={{
                  borderColor: 'var(--pg-border)',
                  backgroundColor: 'var(--pg-surface)',
                  color: 'var(--pg-ink)',
                }}
              >
                {theme === 'dark' ? (
                  <Sun size={18} weight="regular" />
                ) : (
                  <Moon size={18} weight="regular" />
                )}
              </button>

              <Link
                href="/login"
                prefetch={false}
                className="hidden whitespace-nowrap px-3 py-2 text-sm font-medium transition-opacity hover:opacity-75 sm:inline-flex"
                style={{ color: 'var(--pg-ink)' }}
              >
                Sign In
              </Link>

              <Link
                href="/iot-monitor"
                prefetch={false}
                className="hidden items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-transform active:-translate-y-[1px] active:scale-[0.98] sm:inline-flex"
                style={{
                  backgroundColor: 'var(--pg-accent)',
                  color: 'var(--pg-cta-text)',
                }}
              >
                <span>Open IoT Monitor</span>
                <ArrowRight size={15} weight="bold" />
              </Link>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((open) => !open)}
                aria-label="Toggle navigation menu"
                aria-expanded={mobileMenuOpen}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border md:hidden"
                style={{
                  borderColor: 'var(--pg-border)',
                  backgroundColor: 'var(--pg-surface)',
                  color: 'var(--pg-ink)',
                }}
              >
                {mobileMenuOpen ? <X size={18} /> : <List size={18} />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div
              className="border-b px-4 py-4 md:hidden"
              style={{
                borderColor: 'var(--pg-border)',
                backgroundColor: 'var(--pg-bg)',
              }}
            >
              <div className="flex flex-col gap-3 text-sm font-medium">
                <a
                  href="#estimator"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ color: 'var(--pg-ink)' }}
                >
                  Tariff Calculator
                </a>
                <a
                  href="#architecture"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ color: 'var(--pg-ink)' }}
                >
                  Architecture
                </a>
                <a
                  href="#testimonials"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ color: 'var(--pg-ink)' }}
                >
                  Testimonials
                </a>
                <div className="mt-2 flex items-center gap-3 pt-2 border-t" style={{ borderColor: 'var(--pg-border)' }}>
                  <Link
                    href="/login"
                    prefetch={false}
                    className="rounded-lg border px-4 py-2 text-sm font-medium"
                    style={{ borderColor: 'var(--pg-border)', color: 'var(--pg-ink)' }}
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/iot-monitor"
                    prefetch={false}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold"
                    style={{
                      backgroundColor: 'var(--pg-accent)',
                      color: 'var(--pg-cta-text)',
                    }}
                  >
                    <span>Open IoT Monitor</span>
                    <ArrowRight size={15} weight="bold" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </header>

        {children}
      </div>
    </MotionConfig>
  );
}

export function MagneticLinkButton({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 180, damping: 20 });
  const y = useSpring(rawY, { stiffness: 180, damping: 20 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (shouldReduceMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
    rawX.set(dx);
    rawY.set(dy);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      style={shouldReduceMotion ? undefined : { x, y }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="inline-block"
    >
      <Link
        href={href}
        prefetch={false}
        className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-5 py-3 text-sm font-semibold transition-transform active:-translate-y-[1px] active:scale-[0.98]"
        style={{
          backgroundColor: 'var(--pg-accent)',
          color: 'var(--pg-cta-text)',
        }}
      >
        <span>{label}</span>
        <ArrowRight size={16} weight="bold" />
      </Link>
    </motion.div>
  );
}

export function RevealBlock({
  children,
  delay = 0,
  className = '',
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}
