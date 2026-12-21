import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { resolveAllowedForwardedHost, sanitizeRedirectPath } from '@/lib/supabase/config';

export async function GET(request: Request) {
  const { searchParams, origin, host } = new URL(request.url);
  const code = searchParams.get('code');
  const safeNext = sanitizeRedirectPath(searchParams.get('next'), '/iot-monitor');

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const isLocalEnv = process.env.NODE_ENV === 'development';
        const trustedForwardedHost = isLocalEnv
          ? null
          : resolveAllowedForwardedHost(request.headers.get('x-forwarded-host'), host);
        if (trustedForwardedHost) {
          return NextResponse.redirect(`https://${trustedForwardedHost}${safeNext}`);
        }
        return NextResponse.redirect(`${origin}${safeNext}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/iot-monitor/login?error=auth_callback_failed`);
}
