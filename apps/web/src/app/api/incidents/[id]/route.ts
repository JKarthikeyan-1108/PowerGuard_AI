import { NextRequest, NextResponse } from 'next/server';
import { hasAuthenticatedSession, tryProxyToExpress } from '@/lib/backend-proxy';
import {
  getIncidentByIdFromFirestore,
  updateIncidentInFirestore,
} from '@/lib/firestore-service';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const proxied = await tryProxyToExpress(req, `/api/incidents/${encodeURIComponent(id)}`);
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  const incident = getIncidentByIdFromFirestore(id);
  if (!incident) {
    return NextResponse.json({ success: false, error: 'Incident not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: incident });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const rawBody = await req.text();
  const proxied = await tryProxyToExpress(req, `/api/incidents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: rawBody,
  });
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const updated = updateIncidentInFirestore(id, parsed);
  if (!updated) {
    return NextResponse.json({ success: false, error: 'Incident not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: updated });
}
