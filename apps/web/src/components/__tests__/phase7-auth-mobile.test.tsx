import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

const mockUsePathname = vi.fn(() => '/consumer/usage');
vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
}));

import { WaveAuthHeader } from '@/components/auth/WaveAuthHeader';
import { OtpVerification } from '@/components/auth/OtpVerification';
import { ConsumerMobileTabBar } from '@/components/layout/ConsumerMobileTabBar';

// input-otp uses ResizeObserver internally in JSDOM
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver =
  MockResizeObserver as unknown as typeof ResizeObserver;

describe('Phase 7 Auth & Mobile Web', () => {
  it('renders WaveAuthHeader with emblem, wave SVG, and navigation links', () => {
    const { container } = render(<WaveAuthHeader />);
    expect(screen.getByAltText('PowerGuard Emblem')).toBeInTheDocument();
    expect(screen.getByText('Smart Grid Security')).toBeInTheDocument();
    expect(container.querySelector('svg path')).toBeInTheDocument();
  });

  it('renders OtpVerification checking, error (wrong code), and verified states', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <OtpVerification value="123456" onChange={onChange} state="checking" />
    );
    expect(
      screen.getByText('Checking verification code...')
    ).toBeInTheDocument();

    rerender(
      <OtpVerification
        value="000000"
        onChange={onChange}
        state="error"
        errorMessage="Wrong code entered"
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Wrong code entered');

    rerender(
      <OtpVerification value="654321" onChange={onChange} state="verified" />
    );
    expect(
      screen.getByText(/Code verified — signing you in/i)
    ).toBeInTheDocument();
  });

  it('calls onChange when typing into InputOTP', () => {
    const onChange = vi.fn();
    render(<OtpVerification value="" onChange={onChange} state="idle" />);
    const input = screen.getByLabelText('6-digit verification code');
    fireEvent.change(input, { target: { value: '482910' } });
    expect(onChange).toHaveBeenCalledWith('482910');
  });

  it('renders expand-pill ConsumerMobileTabBar on /consumer routes and hides on /admin', () => {
    mockUsePathname.mockReturnValue('/consumer/billing');
    const { rerender } = render(<ConsumerMobileTabBar />);

    const billingLink = screen.getByRole('link', { name: 'Billing' });
    expect(billingLink).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Billing')).toBeInTheDocument();
    expect(screen.queryByText('Usage')).not.toBeInTheDocument();

    mockUsePathname.mockReturnValue('/admin');
    rerender(<ConsumerMobileTabBar />);
    expect(
      screen.queryByRole('navigation', { name: 'Consumer mobile navigation' })
    ).not.toBeInTheDocument();
  });
});
