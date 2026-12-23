import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

const apiGetMock = vi.fn();

vi.mock('@/lib/api', () => ({
  default: {
    get: (...args: unknown[]) => apiGetMock(...args),
  },
}));

vi.mock('@/providers/SocketProvider', () => ({
  useSocket: () => ({ socket: null }),
}));

vi.mock('@xyflow/react', () => ({
  ReactFlow: ({ nodes = [], onNodeClick, children }: any) => (
    <div data-testid="react-flow-mock">
      {nodes.map((node: any) => (
        <div
          key={node.id}
          data-testid={`rf-node-${node.id}`}
          data-pos-x={Math.round(node.position?.x ?? 0)}
          data-pos-y={Math.round(node.position?.y ?? 0)}
          onClick={(e) => onNodeClick?.(e, node)}
        >
          <span>{node.data?.label}</span>
          <span>{node.data?.status || node.data?.riskLevel}</span>
        </div>
      ))}
      {children}
    </div>
  ),
  useNodesState: (initial: any[]) => {
    const [state, setState] = React.useState(initial);
    return [state, setState, vi.fn()];
  },
  useEdgesState: (initial: any[]) => {
    const [state, setState] = React.useState(initial);
    return [state, setState, vi.fn()];
  },
  Controls: () => <div data-testid="rf-controls" />,
  Background: () => <div data-testid="rf-background" />,
  MiniMap: () => <div data-testid="rf-minimap" />,
  Panel: ({ children }: any) => <div>{children}</div>,
  Handle: () => null,
  BaseEdge: () => null,
  getBezierPath: () => ['M0,0 L10,10'],
  Position: { Top: 'top', Bottom: 'bottom' },
}));

import {
  MeterNode,
  TransformerNode,
  resolveMeterState,
  resolveTransformerState,
} from '@/components/digital-twin/NodeComponents';
import { DigitalTwinCanvas } from '@/components/digital-twin/DigitalTwinCanvas';
import DigitalTwinPage from '@/app/(dashboard)/admin/digital-twin/page';

describe('Phase 6 Digital Twin (Transformer & Meter States)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('resolves transformer and meter visual states accurately', () => {
    expect(resolveTransformerState({ loadPercent: 95, status: 'ACTIVE' })).toBe(
      'OVERLOAD'
    );
    expect(resolveTransformerState({ loadPercent: 80, status: 'ACTIVE' })).toBe(
      'WARNING'
    );
    expect(
      resolveTransformerState({ loadPercent: 45, status: 'INACTIVE' })
    ).toBe('OFFLINE');
    expect(resolveTransformerState({ loadPercent: 50, status: 'ACTIVE' })).toBe(
      'ONLINE'
    );

    expect(resolveMeterState({ status: 'TAMPERED' })).toBe('TAMPERED');
    expect(resolveMeterState({ status: 'FAULTY' })).toBe('FAULTY');
    expect(resolveMeterState({ status: 'INACTIVE' })).toBe('OFFLINE');
    expect(resolveMeterState({ status: 'ACTIVE' })).toBe('ONLINE');
  });

  it('renders TransformerNode overload and MeterNode tampered states with badges', () => {
    render(
      <>
        <TransformerNode
          data={{
            label: 'TX-Mylapore-01',
            loadPercent: 96.4,
            capacity: 250,
            currentLoad: 241,
            status: 'ACTIVE',
          }}
        />
        <MeterNode
          data={{
            label: 'MTR-CHN-901',
            status: 'TAMPERED',
            currentPower: 4.82,
          }}
        />
      </>
    );

    expect(screen.getByText('TX-Mylapore-01')).toBeInTheDocument();
    expect(screen.getByText('96.4%')).toBeInTheDocument();
    expect(screen.getByText('OVERLOAD')).toBeInTheDocument();
    expect(screen.getByText('MTR-CHN-901')).toBeInTheDocument();
    expect(screen.getByText('TAMPERED')).toBeInTheDocument();
    expect(screen.getByText('4.82 kW')).toBeInTheDocument();
  });

  it('computes node state summary and opens Node Inspector on click', async () => {
    const topology = {
      nodes: [
        {
          id: 'area_1',
          type: 'area',
          data: { label: 'Mylapore Zone', riskLevel: 'HIGH', meterCount: 3 },
        },
        {
          id: 'tx_1',
          type: 'transformer',
          data: {
            label: 'TX-Mylapore-11kV',
            loadPercent: 92,
            capacity: 200,
            status: 'ACTIVE',
          },
        },
        {
          id: 'meter_1',
          type: 'meter',
          data: { label: 'MTR-01', status: 'ACTIVE', currentPower: 2.1 },
        },
        {
          id: 'meter_2',
          type: 'meter',
          data: { label: 'MTR-02', status: 'INACTIVE', currentPower: 0 },
        },
        {
          id: 'meter_3',
          type: 'meter',
          data: { label: 'MTR-03', status: 'TAMPERED', currentPower: 6.4 },
        },
      ],
      edges: [
        { id: 'e1', source: 'area_1', target: 'tx_1', type: 'powerEdge' },
        { id: 'e2', source: 'tx_1', target: 'meter_1', type: 'powerEdge' },
      ],
    };

    render(
      <DigitalTwinCanvas
        topology={topology}
        loading={false}
        liveReadingEvents={[]}
        liveAlertEvents={[]}
      />
    );

    expect(screen.getByText('1/1')).toBeInTheDocument();

    const meterXs = ['meter_1', 'meter_2', 'meter_3'].map((id) =>
      screen.getByTestId(`rf-node-${id}`).getAttribute('data-pos-x')
    );
    expect(new Set(meterXs).size).toBe(3);

    fireEvent.click(screen.getByTestId('rf-node-meter_3'));
    expect(await screen.findByText('meter Inspector')).toBeInTheDocument();
    expect(screen.getByText('6.40 kW')).toBeInTheDocument();
  });

  it('renders ErrorState gracefully when /grid/topology fails', async () => {
    apiGetMock.mockRejectedValue(new Error('Topology service down'));
    render(<DigitalTwinPage />);
    expect(
      await screen.findByText('Unable to load grid topology')
    ).toBeInTheDocument();
  });
});
