import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import { DataTable, type ColumnDef } from '@/components/ui/data-table';

const apiGetMock = vi.fn();
const apiPatchMock = vi.fn();
const apiPostMock = vi.fn();

vi.mock('@/lib/api', () => ({
  default: {
    get: (...args: unknown[]) => apiGetMock(...args),
    patch: (...args: unknown[]) => apiPatchMock(...args),
    post: (...args: unknown[]) => apiPostMock(...args),
  },
}));

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver =
  MockResizeObserver as unknown as typeof ResizeObserver;

if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = vi.fn();
}

import TheftDetectionPage from '@/app/(dashboard)/utility/theft/page';
import IncidentsPage from '@/app/(dashboard)/admin/incidents/page';
import PredictiveMaintenancePage from '@/app/(dashboard)/admin/maintenance/page';

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

describe('Phase 5 Theft Workflow (ReUI DataGrid, Kibo UI Kanban & Gantt)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders TanStack v9 DataTable rows cleanly', () => {
    const columns: ColumnDef<{ name: string; value: number }>[] = [
      { accessorKey: 'name', header: 'Metric' },
      { accessorKey: 'value', header: 'Value' },
    ];
    render(
      <DataTable
        columns={columns}
        data={[
          { name: 'Billed Load', value: 420 },
          { name: 'Line Loss', value: 18 },
        ]}
      />
    );
    expect(screen.getByText('Billed Load')).toBeInTheDocument();
    expect(screen.getByText('18')).toBeInTheDocument();
  });

  it('renders ReUI DataGrid for utility theft alerts and supports triage actions', async () => {
    apiGetMock.mockImplementation((url: string) => {
      if (url === '/analytics/theft-alerts') {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'MTR-CHN-901',
                account: 'ACC-1042',
                score: 0.94,
                method: 'BYPASS_DETECT',
                date: '2026-12-20 09:15',
              },
              {
                id: 'MTR-CHN-402',
                account: 'ACC-2091',
                score: 0.78,
                method: 'ISOLATION_FOREST',
                date: '2026-12-20 08:10',
              },
            ],
          },
        });
      }
      return Promise.resolve({
        data: {
          data: {
            theftTrendData: [
              { month: 'Jan', detected: 4 },
              { month: 'Feb', detected: 7 },
            ],
          },
        },
      });
    });

    renderWithQuery(<TheftDetectionPage />);

    expect(
      await screen.findByText('MTR-CHN-901')
    ).toBeInTheDocument();
    expect(screen.getByText('MTR-CHN-402')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /dispatch inspectors/i })
    ).toBeInTheDocument();

    const inspectButtons = screen.getAllByRole('button', { name: 'Inspect' });
    fireEvent.click(inspectButtons[0]);
    expect(
      await screen.findByRole('button', { name: 'Queued' })
    ).toBeDisabled();

    const dismissButtons = screen.getAllByRole('button', { name: /dismiss/i });
    fireEvent.click(dismissButtons[0]);
    await waitFor(() => {
      expect(screen.queryByText('MTR-CHN-901')).not.toBeInTheDocument();
    });
  });

  it('renders Kibo UI Kanban columns for admin incidents and supports status updates', async () => {
    apiGetMock.mockResolvedValue({
      data: {
        data: {
          data: [
            {
              id: 'inc-1',
              title: 'Bypass spike at Mylapore Feeder',
              description: 'Sustained zero-neutral reading.',
              priority: 'CRITICAL',
              status: 'OPEN',
              createdAt: '2026-12-20T10:00:00.000Z',
              comments: [],
            },
            {
              id: 'inc-2',
              title: 'Meter tamper alert T-Nagar',
              priority: 'HIGH',
              status: 'INVESTIGATING',
              createdAt: '2026-12-19T14:00:00.000Z',
              comments: [],
            },
          ],
        },
      },
    });
    apiPatchMock.mockResolvedValue({ data: { success: true } });

    render(<IncidentsPage />);

    expect(
      await screen.findByText('Bypass spike at Mylapore Feeder')
    ).toBeInTheDocument();
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getAllByText('Investigating').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Resolved').length).toBeGreaterThan(0);

    const resolveButtons = screen.getAllByRole('button', { name: 'Resolve' });
    fireEvent.click(resolveButtons[0]);
    await waitFor(() => {
      expect(apiPatchMock).toHaveBeenCalledWith('/incidents/inc-1', {
        status: 'RESOLVED',
      });
    });
  });

  it('renders Kibo UI Gantt timeline for predictive maintenance schedules', async () => {
    apiGetMock.mockResolvedValue({
      data: {
        data: {
          riskiestAssets: [
            {
              id: 'asset-1',
              transformer: { name: 'TX-Mylapore-01' },
              primaryRiskFactor: 'Oil temperature spike',
              remainingUsefulLife: 18,
              failureProbability: 0.87,
            },
          ],
          upcomingSchedules: [
            {
              id: 'sched-1',
              status: 'SCHEDULED',
              scheduledDate: '2026-12-24T09:00:00.000Z',
              taskDescription: 'Bushing thermal inspection',
              transformer: { name: 'TX-Mylapore-01' },
              technician: { firstName: 'Arun', lastName: 'Kumar' },
            },
          ],
        },
      },
    });

    render(<PredictiveMaintenancePage />);

    expect(
      await screen.findByText('Maintenance Timeline (Gantt)')
    ).toBeInTheDocument();
    expect(screen.getByText('Substations & Transformers')).toBeInTheDocument();
    expect(
      screen.getAllByText(/TX-Mylapore-01 · Bushing thermal inspection/i).length
    ).toBeGreaterThan(0);
  });
});
