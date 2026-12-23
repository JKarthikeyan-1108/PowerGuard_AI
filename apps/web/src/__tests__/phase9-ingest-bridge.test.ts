import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/backend-proxy', async () => {
  const actual = await vi.importActual<typeof import('@/lib/backend-proxy')>(
    '@/lib/backend-proxy'
  );
  return {
    ...actual,
    tryProxyToExpress: vi.fn().mockResolvedValue(null),
  };
});

import { GET as getTheftAlerts } from '@/app/api/analytics/theft-alerts/route';
import { GET as getTheftHeatmap } from '@/app/api/analytics/theft-heatmap/route';
import { GET as getMeters } from '@/app/api/meters/route';
import { GET as getIncidents } from '@/app/api/incidents/route';
import { PATCH as patchIncident } from '@/app/api/incidents/[id]/route';
import { saveAlertToFirestore, saveReadingToFirestore } from '@/lib/firestore-service';

function authedRequest(url: string, init?: { method?: string; body?: string }) {
  return new NextRequest(url, {
    ...init,
    headers: {
      cookie: 'pg_local_session=1',
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
    },
  });
}

describe('Phase 9 End-to-End Demo Ingest -> Grid / Map / Incidents Pipeline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated requests to fallback dashboard endpoints with 401', async () => {
    const res = await getTheftAlerts(new NextRequest('http://localhost:3000/api/analytics/theft-alerts'));
    expect(res.status).toBe(401);

    const incRes = await getIncidents(new NextRequest('http://localhost:3000/api/incidents'));
    expect(incRes.status).toBe(401);
  });

  it('propagates bypass reading + alert into theft alerts, Chennai heatmap, meters, and OPEN incident', async () => {
    const meterId = 'MTR-SIM-BYPASS-9';
    const alertId = 'ALT-SIM-999';
    const now = new Date().toISOString();

    await saveReadingToFirestore({
      meterId,
      timestamp: now,
      voltage: 230.4,
      current: 0.08,
      power: 8.1,
      cumulativeEnergyKwh: 120.5,
      frequency: 50,
      powerFactor: 0.44,
      dataSource: 'SIMULATOR_THEFT',
      isSimulated: true,
      validationStatus: 'VALID',
    });

    await saveAlertToFirestore({
      id: alertId,
      meterId,
      title: 'Critical Consumption Anomaly',
      description: 'Direct shunt bypass detected on simulated meter.',
      severity: 'CRITICAL',
      status: 'OPEN',
      category: 'TAMPER_BYPASS',
      anomalyScore: -0.145,
      detectedAt: now,
    });

    const alertsRes = await getTheftAlerts(
      authedRequest('http://localhost:3000/api/analytics/theft-alerts')
    );
    expect(alertsRes.status).toBe(200);
    const alertsJson = await alertsRes.json();
    expect(alertsJson.data.some((row: any) => row.id === meterId && row.status === 'CRITICAL')).toBe(
      true
    );

    const heatmapRes = await getTheftHeatmap(
      authedRequest('http://localhost:3000/api/analytics/theft-heatmap')
    );
    const heatmapJson = await heatmapRes.json();
    const heatPoint = heatmapJson.data.find((pt: any) => pt.id === meterId);
    expect(heatPoint).toBeDefined();
    expect(heatPoint.lat).toBeGreaterThan(12.9);
    expect(heatPoint.lng).toBeGreaterThan(80.1);
    expect(heatPoint.riskLevel).toBe('CRITICAL');

    const metersRes = await getMeters(authedRequest('http://localhost:3000/api/meters?limit=100'));
    const metersJson = await metersRes.json();
    expect(metersJson.data.some((m: any) => m.id === meterId && m.status === 'CRITICAL')).toBe(true);

    const incRes = await getIncidents(authedRequest('http://localhost:3000/api/incidents'));
    const incJson = await incRes.json();
    const createdInc = incJson.data.find((inc: any) => inc.alertId === alertId);
    expect(createdInc).toBeDefined();
    expect(createdInc.status).toBe('OPEN');
    expect(createdInc.priority).toBe('CRITICAL');

    const patchRes = await patchIncident(
      authedRequest(`http://localhost:3000/api/incidents/${createdInc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'INVESTIGATING' }),
      }),
      { params: Promise.resolve({ id: createdInc.id }) }
    );
    expect(patchRes.status).toBe(200);
    const patchedJson = await patchRes.json();
    expect(patchedJson.data.status).toBe('INVESTIGATING');
  });
});
