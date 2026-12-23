import { NextRequest, NextResponse } from 'next/server';
import { hasAuthenticatedSession, tryProxyToExpress } from '@/lib/backend-proxy';
import { getMetersFromFirestore } from '@/lib/firestore-service';

export async function GET(req: NextRequest) {
  const search = req.nextUrl.search || '';
  const proxied = await tryProxyToExpress(req, `/api/meters${search}`);
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  const meters = await getMetersFromFirestore();
  const mapped = meters.map((m) => {
    const parts = (m.consumerName || 'PowerGuard Consumer').split(' ');
    return {
      id: m.id,
      serialNumber: m.serialNumber || m.id,
      status: m.status,
      type: 'RESIDENTIAL',
      latitude: m.location.lat,
      longitude: m.location.lng,
      consumer: {
        accountNumber: m.consumerId,
        user: {
          firstName: parts[0] || 'Consumer',
          lastName: parts.slice(1).join(' ') || '',
        },
      },
      transformer: {
        name: m.location.address,
      },
    };
  });

  return NextResponse.json({ success: true, data: mapped });
}
