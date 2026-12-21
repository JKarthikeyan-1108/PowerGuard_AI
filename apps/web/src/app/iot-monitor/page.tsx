import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import SupabasePowerGuardDashboard, {
  type SupabaseAlertRow,
  type SupabaseDeviceSummary,
  type SupabasePowerLog,
} from '@/components/iot/SupabasePowerGuardDashboard';

export const dynamic = 'force-dynamic';

export default async function IoTMonitorPage() {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
        <div className="max-w-lg w-full rounded-xl border border-slate-800 bg-slate-900 p-6 space-y-3">
          <h1 className="text-xl font-bold">Supabase Environment Not Configured</h1>
          <p className="text-sm text-slate-400">
            Configure <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> (or{' '}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>) in{' '}
            <code className="font-mono">apps/web/.env.local</code>, apply the SQL migration under{' '}
            <code className="font-mono">supabase/migrations/</code>, and sign in.
          </p>
          <Link
            href="/iot-monitor/login"
            className="inline-block rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
          >
            Go to Supabase Login
          </Link>
        </div>
      </div>
    );
  }

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims?.sub) {
    redirect('/iot-monitor/login');
  }

  const userId = claims.sub;
  const userEmail = typeof claims.email === 'string' && claims.email ? claims.email : 'user';

  const [devRes, logRes, alertRes] = await Promise.all([
    supabase
      .from('devices')
      .select('id, user_id, name, location, max_wattage, is_online, last_seen_at, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('power_logs')
      .select('id, device_id, voltage, current_amps, power_watts, recorded_at')
      .order('recorded_at', { ascending: false })
      .limit(40),
    supabase
      .from('alerts')
      .select('id, user_id, device_id, alert_type, message, resolved, created_at')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  const queryErrors = [
    devRes.error ? `Devices: ${devRes.error.message}` : null,
    logRes.error ? `Telemetry logs: ${logRes.error.message}` : null,
    alertRes.error ? `Alerts: ${alertRes.error.message}` : null,
  ].filter((msg): msg is string => Boolean(msg));

  return (
    <SupabasePowerGuardDashboard
      userId={userId}
      userEmail={userEmail}
      initialDevices={(devRes.data || []) as SupabaseDeviceSummary[]}
      initialLogs={(logRes.data || []) as SupabasePowerLog[]}
      initialAlerts={(alertRes.data || []) as SupabaseAlertRow[]}
      initialError={queryErrors.length > 0 ? queryErrors.join(' | ') : null}
    />
  );
}
