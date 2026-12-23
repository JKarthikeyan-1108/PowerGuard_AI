import { NextRequest, NextResponse } from 'next/server';
import { hasAuthenticatedSession, tryProxyToExpress } from '@/lib/backend-proxy';
import { getUtilityChartsFallback } from '@/lib/firestore-service';

export async function GET(req: NextRequest) {
  const proxied = await tryProxyToExpress(req, '/api/analytics/utility/charts');
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  return NextResponse.json({ success: true, data: getUtilityChartsFallback() });
}
