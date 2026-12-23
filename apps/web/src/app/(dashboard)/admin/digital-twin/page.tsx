'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

import { DigitalTwinCanvas } from '@/components/digital-twin/DigitalTwinCanvas';
import { ErrorState, PageHeader, StatusBadge } from '@/components/shared';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';
import { useSocket } from '@/providers/SocketProvider';

export default function DigitalTwinPage() {
  const [topology, setTopology] = useState<{
    nodes: any[];
    edges: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [liveReadings, setLiveReadings] = useState<any[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<any[]>([]);

  const { socket } = useSocket();

  const fetchTopology = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get('/grid/topology');
      setTopology(res.data?.data ?? { nodes: [], edges: [] });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTopology();
    const interval = setInterval(fetchTopology, 60000);
    return () => clearInterval(interval);
  }, [fetchTopology]);

  useEffect(() => {
    if (!socket) return;

    let readingBatch: any[] = [];
    const handleNewReading = (reading: any) => {
      readingBatch.push(reading);
    };

    socket.on('meter:new-reading', handleNewReading);

    const flushInterval = setInterval(() => {
      if (readingBatch.length > 0) {
        setLiveReadings([...readingBatch]);
        readingBatch = [];
      }
    }, 500);

    return () => {
      socket.off('meter:new-reading', handleNewReading);
      clearInterval(flushInterval);
    };
  }, [socket]);

  useEffect(() => {
    if (!socket) return;

    const handleNewAlert = (alert: any) => {
      setLiveAlerts((prev) => [...prev, alert]);
      if (alert.severity === 'CRITICAL') {
        setTimeout(fetchTopology, 1000);
      }
    };

    socket.on('alert:new', handleNewAlert);
    return () => {
      socket.off('alert:new', handleNewAlert);
    };
  }, [socket, fetchTopology]);

  return (
    <div className="flex flex-col gap-4 min-h-[calc(100vh-8rem)] lg:h-[calc(100vh-6.5rem)]">
      <PageHeader
        title="Smart Grid"
        accent="Digital Twin"
        description="Live electrical feeder topology showing transformer load states, tamper escalations, and real-time meter power flow."
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge
              status={socket ? 'ONLINE' : 'ACTIVE'}
              label={socket ? 'Live Socket Feed' : 'Topology Sync'}
              showDot
              pulse={Boolean(socket)}
              size="md"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={fetchTopology}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        }
      />

      {error ? (
        <ErrorState
          compact
          title="Unable to load grid topology"
          error={error}
          onRetry={fetchTopology}
        />
      ) : null}

      <div className="h-[560px] lg:h-auto lg:flex-1 lg:min-h-[520px]">
        <DigitalTwinCanvas
          topology={topology}
          loading={loading}
          liveReadingEvents={liveReadings}
          liveAlertEvents={liveAlerts}
        />
      </div>
    </div>
  );
}
