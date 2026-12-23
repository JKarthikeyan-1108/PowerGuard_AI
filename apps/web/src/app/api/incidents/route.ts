import { NextRequest, NextResponse } from 'next/server';
import { hasAuthenticatedSession, tryProxyToExpress } from '@/lib/backend-proxy';
import { getIncidentsFromFirestore } from '@/lib/firestore-service';

export async function GET(req: NextRequest) {
  const search = req.nextUrl.search || '';
  const proxied = await tryProxyToExpress(req, `/api/incidents${search}`);
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  return NextResponse.json({ success: true, data: getIncidentsFromFirestore() });
}
