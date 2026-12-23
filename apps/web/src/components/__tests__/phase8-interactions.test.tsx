import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExpandingSearch,
  HoldToConfirmButton,
  ProgressExportButton,
} from '@/components/shared';

describe('Phase 8 Interactions (Hold-to-Confirm, Export Progress, Expanding Search)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('requires holding HoldToConfirmButton for full duration and cancels on early release', async () => {
    const onConfirm = vi.fn();
    render(
      <HoldToConfirmButton
        onConfirm={onConfirm}
        label="Hold to Delete Account"
        holdingLabel="Keep holding..."
        confirmedLabel="Account Deleted"
        holdDurationMs={1000}
      />
    );

    const btn = screen.getByRole('button', { name: /hold to delete account/i });

    // Early release must cancel without calling onConfirm
    fireEvent.pointerDown(btn, { button: 0, pointerType: 'mouse' });
    expect(screen.getByText('Keep holding...')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.pointerUp(btn);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Hold to Delete Account')).toBeInTheDocument();

    // Holding past holdDurationMs triggers onConfirm once and renders confirmed state
    fireEvent.pointerDown(btn, { button: 0, pointerType: 'mouse' });
    await act(async () => {
      vi.advanceTimersByTime(1100);
      await Promise.resolve();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Account Deleted')).toBeInTheDocument();
  });

  it('morphs ProgressExportButton through progress state to done after export resolves', async () => {
    let resolveExport!: () => void;
    const onExport = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveExport = resolve;
        })
    );

    render(
      <ProgressExportButton
        onExport={onExport}
        label="Export CSV"
        progressLabel="Exporting"
        doneLabel="Exported"
      />
    );

    const btn = screen.getByRole('button', { name: /export csv/i });
    fireEvent.click(btn);
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(btn).toHaveAttribute('data-export-state', 'progress');

    await act(async () => {
      vi.advanceTimersByTime(200);
      resolveExport();
      await Promise.resolve();
    });

    expect(btn).toHaveAttribute('data-export-state', 'done');
    expect(screen.getByText('Exported')).toBeInTheDocument();
  });

  it('expands, filters, clears, and collapses ExpandingSearch cleanly', () => {
    function Wrapper() {
      const [val, setVal] = useState('');
      return (
        <ExpandingSearch
          value={val}
          onChange={setVal}
          placeholder="Search users..."
          ariaLabel="Search system users"
        />
      );
    }

    const { container } = render(<Wrapper />);
    const root = container.firstChild as HTMLElement;
    expect(root).toHaveAttribute('data-expanded', 'false');

    const trigger = screen.getByRole('button', { name: /search system users/i });
    fireEvent.click(trigger);
    expect(root).toHaveAttribute('data-expanded', 'true');

    const input = screen.getByPlaceholderText('Search users...');
    fireEvent.change(input, { target: { value: 'Alice' } });
    expect(input).toHaveValue('Alice');

    const clearBtn = screen.getByRole('button', { name: /clear search/i });
    fireEvent.click(clearBtn);
    expect(input).toHaveValue('');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(root).toHaveAttribute('data-expanded', 'false');
  });
});
