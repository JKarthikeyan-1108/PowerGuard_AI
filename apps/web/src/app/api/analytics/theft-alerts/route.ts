import { NextRequest, NextResponse } from 'next/server';
import { hasAuthenticatedSession, tryProxyToExpress } from '@/lib/backend-proxy';
import { getAlertsFromFirestore, getMetersFromFirestore } from '@/lib/firestore-service';

export async function GET(req: NextRequest) {
  const proxied = await tryProxyToExpress(req, '/api/analytics/theft-alerts');
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  const [alerts, meters] = await Promise.all([getAlertsFromFirestore(), getMetersFromFirestore()]);
  const meterMap = new Map(meters.map((m) => [m.id, m]));

  const rows = alerts
    .filter((a) => a.status !== 'RESOLVED' && a.status !== 'FALSE_POSITIVE')
    .slice(0, 25)
    .map((a) => {
      const meter = meterMap.get(a.meterId);
      const confidence =
        a.severity === 'CRITICAL'
          ? 0.95
          : Math.min(0.94, Math.max(0.82, Math.abs(a.anomalyScore ?? 0) * 2 + 0.85));

      return {
        id: a.meterId || a.id,
        account: meter?.consumerName || a.consumerName || a.consumerId || `ACC-${a.meterId}`,
        score: Number(confidence.toFixed(2)),
        method: a.title,
        date: new Date(a.detectedAt).toLocaleString(),
        status: a.severity,
        area: meter?.location?.address || 'Chennai Metro Grid',
      };
    });

  return NextResponse.json({ success: true, data: rows });
}
