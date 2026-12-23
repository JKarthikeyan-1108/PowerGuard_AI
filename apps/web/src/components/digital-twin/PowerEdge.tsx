import React from 'react';
import { BaseEdge, type EdgeProps, getBezierPath } from '@xyflow/react';

export type PowerEdgeState = 'ONLINE' | 'WARNING' | 'CRITICAL' | 'OFFLINE';

const EDGE_STATE_STYLES: Record<
  PowerEdgeState,
  { track: string; flow: string; duration: string; animated: boolean }
> = {
  ONLINE: {
    track: '#334155',
    flow: '#10b981',
    duration: '1.1s',
    animated: true,
  },
  WARNING: {
    track: '#78350f',
    flow: '#f59e0b',
    duration: '0.85s',
    animated: true,
  },
  CRITICAL: {
    track: '#7f1d1d',
    flow: '#ef4444',
    duration: '0.55s',
    animated: true,
  },
  OFFLINE: {
    track: '#1e293b',
    flow: '#475569',
    duration: '0s',
    animated: false,
  },
};

export const PowerEdge = ({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  animated,
  data,
}: EdgeProps) => {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const rawState = (
    (data as { edgeState?: PowerEdgeState } | undefined)?.edgeState ||
    (animated ? 'ONLINE' : 'OFFLINE')
  ).toUpperCase() as PowerEdgeState;

  const palette = EDGE_STATE_STYLES[rawState] ?? EDGE_STATE_STYLES.ONLINE;
  const shouldAnimate = rawState !== 'OFFLINE' && (animated ?? palette.animated);

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          stroke: palette.track,
          strokeWidth: 2,
          strokeOpacity: rawState === 'OFFLINE' ? 0.35 : 0.65,
          strokeDasharray: rawState === 'OFFLINE' ? '4 4' : undefined,
        }}
      />

      {shouldAnimate ? (
        <BaseEdge
          path={edgePath}
          style={{
            ...style,
            stroke: palette.flow,
            strokeWidth: rawState === 'CRITICAL' ? 2.5 : 2,
            strokeDasharray: '8 6',
            animation: `pgPowerFlow ${palette.duration} linear infinite`,
          }}
        />
      ) : null}
    </>
  );
};
