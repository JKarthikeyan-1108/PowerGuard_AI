import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { TariffExplorerIsland } from '@/components/landing/TariffExplorerIsland';
import { PowerGuardLanding } from '@/components/landing/PowerGuardLanding';

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

describe('PowerGuard Landing Showcase & Tariff Explorer', () => {
  it('computes exact TNPDCL LT-IA totals interactively across the 500 -> 501 cliff', () => {
    render(<TariffExplorerIsland />);

    expect(screen.getByText('₹2,048.40')).toBeInTheDocument();
    expect(screen.getByText(/ABOVE 500 SCHEDULE/i)).toBeInTheDocument();

    const preset500 = screen.getByRole('button', { name: '500 u' });
    fireEvent.click(preset500);

    expect(screen.getByText('₹1,570.00')).toBeInTheDocument();
    expect(screen.getByText(/UP TO 500 SCHEDULE/i)).toBeInTheDocument();
    expect(screen.queryByText(/Crossing 500 units/i)).not.toBeInTheDocument();
  });

  it('renders Tailark Stats/FAQs and two SmoothUI interactive workflows', () => {
    render(<PowerGuardLanding />);

    // Tailark sections
    expect(screen.getByText('Verify every feeder.')).toBeInTheDocument();
    expect(screen.getByText('Frequently Asked Questions')).toBeInTheDocument();

    // SmoothUI AnimatedStepper interaction
    const nextBtn = screen.getByRole('button', { name: 'Next Step' });
    fireEvent.click(nextBtn);
    expect(
      screen.getByText(/Overload & bypass alerts before fault propagation/i)
    ).toBeInTheDocument();

    // SmoothUI ExpandableCards interaction
    const substationBtn = screen.getByRole('button', {
      name: /Feeder Substation/i,
    });
    fireEvent.click(substationBtn);
    expect(substationBtn).toHaveAttribute('aria-expanded', 'true');
  });

  it('contains zero em-dashes or en-dashes in landing showcase files', () => {
    const dir = path.resolve(process.cwd(), 'src/components/landing');
    const files = [
      'MotionPrimitives.tsx',
      'TariffExplorerIsland.tsx',
      'PowerGuardLanding.tsx',
      'LandingInteractionsIsland.tsx',
    ];
    for (const file of files) {
      const content = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(content).not.toContain('—');
      expect(content).not.toContain('–');
    }
  });
});
