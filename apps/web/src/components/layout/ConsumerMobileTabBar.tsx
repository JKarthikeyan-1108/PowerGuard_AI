'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  LayoutDashboard,
  Lightbulb,
  Receipt,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const CONSUMER_TABS = [
  { label: 'Home', href: '/consumer', icon: LayoutDashboard },
  { label: 'Usage', href: '/consumer/usage', icon: BarChart3 },
  { label: 'Billing', href: '/consumer/billing', icon: Receipt },
  { label: 'Alerts', href: '/consumer/alerts', icon: Bell },
  { label: 'Tips', href: '/consumer/recommendations', icon: Lightbulb },
] as const;

export function ConsumerMobileTabBar() {
  const pathname = usePathname();

  if (!pathname?.startsWith('/consumer')) {
    return null;
  }

  return (
    <nav
      aria-label="Consumer mobile navigation"
      className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-[390px] -translate-x-1/2 md:hidden"
    >
      <div className="flex items-center justify-between gap-1 rounded-full border border-border/80 bg-card/95 p-1.5 shadow-xl backdrop-blur-md">
        {CONSUMER_TABS.map((tab) => {
          const isActive =
            tab.href === '/consumer'
              ? pathname === '/consumer'
              : pathname.startsWith(tab.href);
          const Icon = tab.icon;

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-label={tab.label}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex h-10 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isActive
                  ? 'px-3.5 text-primary-foreground'
                  : 'px-3 text-muted-foreground hover:text-foreground'
              )}
            >
              {isActive ? (
                <motion.span
                  layoutId="consumer-mobile-expand-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-primary shadow-sm"
                />
              ) : null}

              <span className="relative z-10 flex items-center gap-1.5">
                <Icon className="h-4 w-4 shrink-0" />
                <AnimatePresence initial={false}>
                  {isActive ? (
                    <motion.span
                      key={`${tab.href}-label`}
                      initial={{ opacity: 0, width: 0 }}
                      animate={{ opacity: 1, width: 'auto' }}
                      exit={{ opacity: 0, width: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden whitespace-nowrap text-xs font-semibold"
                    >
                      {tab.label}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
