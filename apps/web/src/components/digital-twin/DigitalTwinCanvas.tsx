'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  type Edge,
  type Node,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import {
  Activity,
  CheckCircle2,
  Flame,
  Network,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';

import { EmptyState, LoadingState, StatusBadge } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  AreaNode,
  MeterNode,
  TransformerNode,
  resolveMeterState,
  resolveTransformerState,
} from './NodeComponents';
import { PowerEdge, type PowerEdgeState } from './PowerEdge';

const nodeTypes = {
  area: AreaNode,
  transformer: TransformerNode,
  meter: MeterNode,
};

const edgeTypes = {
  powerEdge: PowerEdge,
};

const NODE_DIMENSIONS: Record<string, { width: number; height: number }> = {
  area: { width: 280, height: 110 },
  transformer: { width: 280, height: 140 },
  meter: { width: 220, height: 108 },
};

function getLayoutedElements(
  nodes: any[],
  edges: any[],
  direction: 'TB' | 'LR' = 'TB'
) {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: direction, nodesep: 48, ranksep: 110 });

  nodes.forEach((node) => {
    const dims = NODE_DIMENSIONS[node.type] ?? { width: 220, height: 108 };
    // Dagre mutates each node's label object in place to write x/y coordinates.
    graph.setNode(node.id, { ...dims });
  });

  edges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });

  dagre.layout(graph);

  const layoutedNodes = nodes.map((node) => {
    const pos = graph.node(node.id);
    const dims = NODE_DIMENSIONS[node.type] ?? { width: 200, height: 100 };
    return {
      ...node,
      position: pos
        ? {
            x: pos.x - dims.width / 2,
            y: pos.y - dims.height / 2,
          }
        : node.position ?? { x: 0, y: 0 },
    };
  });

  return { nodes: layoutedNodes, edges };
}

function getEdgeStateFromNodes(
  edge: Edge,
  nodeMap: Map<string, Node>
): PowerEdgeState {
  const target = nodeMap.get(edge.target);
  if (!target) return edge.animated ? 'ONLINE' : 'OFFLINE';

  if (target.type === 'meter') {
    const mState = resolveMeterState(target.data as { status?: string });
    if (mState === 'TAMPERED' || mState === 'FAULTY' || mState === 'OVERLOAD') {
      return 'CRITICAL';
    }
    if (mState === 'OFFLINE') return 'OFFLINE';
    return 'ONLINE';
  }

  if (target.type === 'transformer') {
    const tState = resolveTransformerState(
      target.data as { loadPercent?: number; status?: string }
    );
    if (tState === 'OVERLOAD') return 'CRITICAL';
    if (tState === 'WARNING') return 'WARNING';
    if (tState === 'OFFLINE') return 'OFFLINE';
    return 'ONLINE';
  }

  return edge.animated ? 'ONLINE' : 'OFFLINE';
}

interface DigitalTwinCanvasProps {
  topology: { nodes: any[]; edges: any[] } | null;
  loading: boolean;
  liveReadingEvents: any[];
  liveAlertEvents: any[];
}

export const DigitalTwinCanvas = ({
  topology,
  loading,
  liveReadingEvents,
  liveAlertEvents,
}: DigitalTwinCanvasProps) => {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [alertsOnly, setAlertsOnly] = useState(false);

  // Apply clean dagre layout when topology changes
  useEffect(() => {
    if (topology && topology.nodes.length > 0) {
      const { nodes: layoutedNodes, edges: layoutedEdges } =
        getLayoutedElements(topology.nodes, topology.edges);
      setNodes(layoutedNodes);
      setEdges(layoutedEdges);
    } else if (topology && topology.nodes.length === 0) {
      setNodes([]);
      setEdges([]);
    }
  }, [topology, setNodes, setEdges]);

  // Handle Live Telemetry Flashes
  useEffect(() => {
    if (!liveReadingEvents.length) return;

    setNodes((nds) =>
      nds.map((node) => {
        if (node.type === 'meter') {
          const cleanId = node.id.replace('meter_', '');
          const recentReading = liveReadingEvents.find(
            (r) => r.meterId && String(r.meterId).includes(cleanId)
          );
          if (recentReading) {
            return {
              ...node,
              data: {
                ...node.data,
                recentlyUpdated: true,
                currentPower: recentReading.value ?? node.data.currentPower,
              },
            };
          }
        }
        if (node.data?.recentlyUpdated) {
          return {
            ...node,
            data: { ...node.data, recentlyUpdated: false },
          };
        }
        return node;
      })
    );

    const timer = setTimeout(() => {
      setNodes((nds) =>
        nds.map((n) =>
          n.data?.recentlyUpdated
            ? { ...n, data: { ...n.data, recentlyUpdated: false } }
            : n
        )
      );
    }, 1000);

    return () => clearTimeout(timer);
  }, [liveReadingEvents, setNodes]);

  // Handle Live Alert Escalations (immediately reflect TAMPERED / FAULTY / OVERLOAD on nodes)
  useEffect(() => {
    if (!liveAlertEvents.length) return;
    const latest = liveAlertEvents[liveAlertEvents.length - 1];
    if (!latest) return;

    const targetMeterId = latest.meterId ? String(latest.meterId) : null;
    const targetTxId = latest.transformerId
      ? String(latest.transformerId)
      : null;
    const alertTypeUpper = String(
      latest.alertType || latest.type || ''
    ).toUpperCase();
    const nextMeterStatus = alertTypeUpper.includes('TAMPER')
      ? 'TAMPERED'
      : alertTypeUpper.includes('OVERLOAD')
        ? 'OVERLOAD'
        : 'FAULTY';

    setNodes((nds) =>
      nds.map((node) => {
        if (
          node.type === 'meter' &&
          targetMeterId &&
          node.id.replace('meter_', '').includes(targetMeterId)
        ) {
          return {
            ...node,
            data: {
              ...node.data,
              status: nextMeterStatus,
              recentlyUpdated: false,
            },
          };
        }
        if (
          node.type === 'transformer' &&
          targetTxId &&
          node.id.replace('transformer_', '').includes(targetTxId)
        ) {
          return {
            ...node,
            data: {
              ...node.data,
              status: 'OVERLOAD',
            },
          };
        }
        return node;
      })
    );
  }, [liveAlertEvents, setNodes]);

  const stats = useMemo(() => {
    let onlineMeters = 0;
    let offlineMeters = 0;
    let alertMeters = 0;
    let transformersTotal = 0;
    let transformersAlert = 0;

    nodes.forEach((n) => {
      if (n.type === 'meter') {
        const state = resolveMeterState(n.data as { status?: string });
        if (state === 'ONLINE') onlineMeters++;
        else if (state === 'OFFLINE') offlineMeters++;
        else alertMeters++;
      } else if (n.type === 'transformer') {
        transformersTotal++;
        const tState = resolveTransformerState(
          n.data as { loadPercent?: number; status?: string }
        );
        if (tState === 'OVERLOAD' || tState === 'WARNING') {
          transformersAlert++;
        }
      }
    });

    return {
      onlineMeters,
      offlineMeters,
      alertMeters,
      transformersTotal,
      transformersAlert,
    };
  }, [nodes]);

  const displayNodes = useMemo(() => {
    if (!alertsOnly) return nodes;
    return nodes.map((node) => {
      if (node.type === 'meter') {
        const state = resolveMeterState(node.data as { status?: string });
        const keepHighlighted = state !== 'ONLINE';
        return {
          ...node,
          style: {
            ...node.style,
            opacity: keepHighlighted ? 1 : 0.25,
          },
        };
      }
      if (node.type === 'transformer') {
        const state = resolveTransformerState(
          node.data as { loadPercent?: number; status?: string }
        );
        return {
          ...node,
          style: {
            ...node.style,
            opacity: state === 'OVERLOAD' || state === 'WARNING' ? 1 : 0.45,
          },
        };
      }
      return node;
    });
  }, [nodes, alertsOnly]);

  const displayEdges = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return edges.map((edge) => {
      const edgeState = getEdgeStateFromNodes(edge, nodeMap);
      return {
        ...edge,
        data: { ...edge.data, edgeState },
        style: {
          ...edge.style,
          opacity: alertsOnly && edgeState === 'ONLINE' ? 0.2 : 1,
        },
      };
    });
  }, [edges, nodes, alertsOnly]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  const selectedNodeState = useMemo(() => {
    if (!selectedNode) return 'UNKNOWN';
    if (selectedNode.type === 'transformer') {
      return resolveTransformerState(
        selectedNode.data as { loadPercent?: number; status?: string }
      );
    }
    if (selectedNode.type === 'meter') {
      return resolveMeterState(selectedNode.data as { status?: string });
    }
    return String(selectedNode.data?.riskLevel || 'ACTIVE').toUpperCase();
  }, [selectedNode]);

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
  }, []);

  if (loading) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 rounded-xl border border-border/60 p-6">
        <LoadingState
          variant="chart"
          height={320}
          label="Constructing Digital Twin Topology"
        />
      </div>
    );
  }

  if (!nodes.length) {
    return (
      <div className="w-full h-full flex items-center justify-center rounded-xl border border-border/60 bg-slate-950 p-6">
        <EmptyState
          icon={Network}
          title="No grid topology nodes discovered"
          description="Register transformers and smart meters in your service zones to populate the live digital twin graph."
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-[560px] lg:h-full lg:min-h-[520px] rounded-xl border border-slate-800 overflow-hidden bg-slate-950">
      <style>
        {`
          @keyframes pgPowerFlow {
            from { stroke-dashoffset: 28; }
            to { stroke-dashoffset: 0; }
          }
        `}
      </style>
      <ReactFlow
        colorMode="dark"
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        onPaneClick={() => setSelectedNodeId(null)}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.28 }}
        minZoom={0.15}
        className="digital-twin-canvas"
      >
        <Background color="#1e293b" gap={24} size={2} />
        <Controls className="bg-slate-900 border-slate-700 fill-slate-300" />
        <MiniMap
          className="hidden md:block !bg-slate-900/90 !border-slate-700 rounded-lg"
          maskColor="rgba(2, 6, 23, 0.7)"
          nodeColor={(node) => {
            if (node.type === 'transformer') {
              const s = resolveTransformerState(node.data as any);
              return s === 'OVERLOAD'
                ? '#ef4444'
                : s === 'WARNING'
                  ? '#f59e0b'
                  : '#3b82f6';
            }
            if (node.type === 'meter') {
              const s = resolveMeterState(node.data as any);
              return s === 'TAMPERED' || s === 'FAULTY' || s === 'OVERLOAD'
                ? '#ef4444'
                : s === 'OFFLINE'
                  ? '#64748b'
                  : '#10b981';
            }
            return '#6366f1';
          }}
        />

        {/* Top-left State Summary & Alert Filter */}
        <Panel position="top-left" className="m-3 max-w-[calc(100vw-2.5rem)]">
          <Card className="bg-slate-900/90 border-slate-700/80 backdrop-blur">
            <CardContent className="p-3 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <div className="leading-tight">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Online
                  </span>
                  <span className="font-bold text-sm text-slate-100 tabular-nums">
                    {stats.onlineMeters}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <WifiOff className="h-4 w-4 text-slate-400" />
                <div className="leading-tight">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Offline
                  </span>
                  <span className="font-bold text-sm text-slate-100 tabular-nums">
                    {stats.offlineMeters}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-red-500" />
                <div className="leading-tight">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Tamper / Fault
                  </span>
                  <span className="font-bold text-sm text-slate-100 tabular-nums">
                    {stats.alertMeters}
                  </span>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-700/80">
                <Flame className="h-4 w-4 text-amber-500" />
                <div className="leading-tight">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                    TX Alerts
                  </span>
                  <span className="font-bold text-sm text-slate-100 tabular-nums">
                    {stats.transformersAlert}/{stats.transformersTotal}
                  </span>
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                variant={alertsOnly ? 'destructive' : 'outline'}
                className="h-7 px-2.5 text-xs ml-auto border-slate-700"
                onClick={() => setAlertsOnly((prev) => !prev)}
              >
                <Activity className="h-3.5 w-3.5 mr-1" />
                {alertsOnly ? 'Showing Alerts' : 'Focus Alerts'}
              </Button>
            </CardContent>
          </Card>
        </Panel>

        {/* Bottom-center compact Feeder Legend */}
        <Panel position="bottom-center" className="mb-3 hidden sm:block">
          <div className="flex items-center gap-4 rounded-full border border-slate-700/80 bg-slate-900/90 px-4 py-1.5 text-[11px] text-slate-300 backdrop-blur">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Normal Flow
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> High Load (&gt;75%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-500" /> Overload / Tamper
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-500" /> Offline
            </span>
          </div>
        </Panel>

        {/* Top-right Selected Node Inspector */}
        {selectedNode ? (
          <Panel position="top-right" className="m-3 w-64 sm:w-72">
            <Card className="bg-slate-900/95 border-slate-700/90 text-slate-100 backdrop-blur shadow-xl">
              <CardContent className="p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      {selectedNode.type || 'Node'} Inspector
                    </p>
                    <p className="text-sm font-bold truncate">
                      {String(selectedNode.data?.label || selectedNode.id)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-slate-400 hover:text-slate-100"
                    onClick={() => setSelectedNodeId(null)}
                    aria-label="Close inspector"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex items-center justify-between text-xs border-y border-slate-800 py-2">
                  <span className="text-slate-400">State</span>
                  <StatusBadge status={selectedNodeState} size="sm" />
                </div>

                {selectedNode.type === 'transformer' ? (
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Utilization</span>
                      <span className="font-semibold tabular-nums">
                        {Number(selectedNode.data?.loadPercent ?? 0).toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Capacity</span>
                      <span className="tabular-nums">
                        {String(selectedNode.data?.capacity ?? 100)} kVA
                      </span>
                    </div>
                  </div>
                ) : null}

                {selectedNode.type === 'meter' ? (
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Active Power</span>
                      <span className="font-semibold tabular-nums">
                        {selectedNode.data?.currentPower !== undefined
                          ? `${Number(selectedNode.data.currentPower).toFixed(2)} kW`
                          : '--'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Node ID</span>
                      <span className="font-mono text-[11px] text-slate-300">
                        {selectedNode.id}
                      </span>
                    </div>
                  </div>
                ) : null}

                {selectedNode.type === 'area' ? (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Monitored Meters</span>
                    <span className="font-semibold tabular-nums">
                      {String(selectedNode.data?.meterCount ?? 0)}
                    </span>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </Panel>
        ) : null}
      </ReactFlow>
    </div>
  );
};
