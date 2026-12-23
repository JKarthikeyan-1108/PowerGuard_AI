import { NextRequest, NextResponse } from 'next/server';
import { hasAuthenticatedSession, tryProxyToExpress } from '@/lib/backend-proxy';
import { addIncidentCommentInFirestore } from '@/lib/firestore-service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const rawBody = await req.text();
  const proxied = await tryProxyToExpress(
    req,
    `/api/incidents/${encodeURIComponent(id)}/comments`,
    { method: 'POST', body: rawBody }
  );
  if (proxied) return proxied;

  if (!hasAuthenticatedSession(req)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  let parsed: { content?: string } = {};
  try {
    parsed = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const content = typeof parsed.content === 'string' ? parsed.content.trim() : '';
  if (!content) {
    return NextResponse.json({ success: false, error: 'Comment content is required' }, { status: 400 });
  }

  const comment = addIncidentCommentInFirestore(id, content);
  if (!comment) {
    return NextResponse.json({ success: false, error: 'Incident not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: comment }, { status: 201 });
}
