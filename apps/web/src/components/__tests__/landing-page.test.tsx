import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { TariffExplorerIsland } from '@/components/landing/TariffExplorerIsland';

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

  it('contains zero em-dashes or en-dashes in landing showcase files', () => {
    const dir = path.resolve(process.cwd(), 'src/components/landing');
    const files = ['MotionPrimitives.tsx', 'TariffExplorerIsland.tsx', 'PowerGuardLanding.tsx'];
    for (const file of files) {
      const content = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(content).not.toContain('—');
      expect(content).not.toContain('–');
    }
  });
});
