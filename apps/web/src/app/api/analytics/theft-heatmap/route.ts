import { NextRequest, NextResponse } from 'next/server';
import { hasAuthenticatedSession, tryProxyToExpress } from '@/lib/backend-proxy';
import { getAlertsFromFirestore, getMetersFromFirestore } from '@/lib/firestore-service';

export async function GET(req: NextRequest) {
  const proxied = await tryProxyToExpress(req, '/api/analytics/theft-heatmap');
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  const [alerts, meters] = await Promise.all([getAlertsFromFirestore(), getMetersFromFirestore()]);
  const alertByMeter = new Map<string, (typeof alerts)[number]>();
  for (const alert of alerts) {
    if (!alertByMeter.has(alert.meterId)) {
      alertByMeter.set(alert.meterId, alert);
    }
  }

  const points = meters
    .filter((m) => {
      const alert = alertByMeter.get(m.id) || alertByMeter.get(m.serialNumber);
      return Boolean(alert) || m.status === 'WARNING' || m.status === 'CRITICAL';
    })
    .map((m) => {
      const alert = alertByMeter.get(m.id) || alertByMeter.get(m.serialNumber);
      const isCritical = m.status === 'CRITICAL' || alert?.severity === 'CRITICAL';
      return {
        id: m.id,
        lat: m.location.lat,
        lng: m.location.lng,
        riskLevel: isCritical ? 'CRITICAL' : 'HIGH',
        probability: isCritical ? 0.95 : 0.86,
      };
    });

  return NextResponse.json({ success: true, data: points });
}
