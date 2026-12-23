'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ExpandingSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  shortcutLabel?: string;
  expandedWidthClass?: string;
  className?: string;
  ariaLabel?: string;
  defaultExpanded?: boolean;
}

export function ExpandingSearch({
  value,
  onChange,
  placeholder = 'Search...',
  shortcutLabel,
  expandedWidthClass = 'w-52 sm:w-64',
  className,
  ariaLabel = 'Search',
  defaultExpanded = false,
}: ExpandingSearchProps) {
  const [focused, setFocused] = useState(defaultExpanded);
  const inputRef = useRef<HTMLInputElement>(null);

  const isExpanded = focused || value.trim().length > 0;

  useEffect(() => {
    if (focused && inputRef.current) {
      inputRef.current.focus();
    }
  }, [focused]);

  const handleOpen = () => {
    setFocused(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleClear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div
      data-expanded={isExpanded}
      className={cn(
        'relative flex h-9 items-center overflow-hidden rounded-lg border transition-all duration-200 ease-out',
        isExpanded
          ? cn(
              expandedWidthClass,
              'border-primary/40 bg-background shadow-xs ring-2 ring-primary/15'
            )
          : 'w-9 border-input bg-background/80 hover:bg-muted/50',
        className
      )}
    >
      <button
        type="button"
        onClick={handleOpen}
        aria-label={ariaLabel}
        aria-expanded={isExpanded}
        className="flex h-9 w-9 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none"
      >
        <Search className="h-4 w-4" />
      </button>

      <input
        ref={inputRef}
        type="text"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          if (!value.trim()) {
            setFocused(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onChange('');
            setFocused(false);
            inputRef.current?.blur();
          }
        }}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70 transition-opacity duration-150',
          isExpanded ? 'pr-2 opacity-100' : 'pointer-events-none w-0 p-0 opacity-0'
        )}
      />

      {isExpanded && value.length > 0 ? (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label="Clear search"
          className="mr-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : isExpanded && shortcutLabel ? (
        <kbd className="mr-2 hidden lg:inline-flex h-5 shrink-0 select-none items-center rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
          {shortcutLabel}
        </kbd>
      ) : null}
    </div>
  );
}
