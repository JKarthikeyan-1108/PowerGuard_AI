'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { generatePlainDeviceToken, sha256Hex } from '@/lib/supabase/token';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { LineChartComponent } from '@/components/charts/Charts';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  LogOut,
  Plus,
  Receipt,
  Trash2,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';

export interface SupabaseDeviceSummary {
  id: string;
  user_id: string;
  name: string;
  location: string | null;
  max_wattage: number | null;
  is_online: boolean;
  last_seen_at: string | null;
  created_at: string;
}

export interface SupabasePowerLog {
  id: number;
  device_id: string;
  voltage: number;
  current_amps: number;
  power_watts: number;
  recorded_at: string;
}

export interface SupabaseAlertRow {
  id: string;
  user_id: string;
  device_id: string;
  alert_type: string;
  message: string;
  resolved: boolean;
  created_at: string;
}

interface Props {
  userId: string;
  userEmail: string;
  initialDevices: SupabaseDeviceSummary[];
  initialLogs: SupabasePowerLog[];
  initialAlerts: SupabaseAlertRow[];
  initialError?: string | null;
}

export default function SupabasePowerGuardDashboard({
  userId,
  userEmail,
  initialDevices,
  initialLogs,
  initialAlerts,
  initialError = null,
}: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [devices, setDevices] = useState<SupabaseDeviceSummary[]>(initialDevices);
  const [logs, setLogs] = useState<SupabasePowerLog[]>(initialLogs);
  const [alerts, setAlerts] = useState<SupabaseAlertRow[]>(initialAlerts);
  const [queryError, setQueryError] = useState<string | null>(initialError);

  // Device registration state
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [maxWattage, setMaxWattage] = useState('3500');
  const [creating, setCreating] = useState(false);

  // One-time token modal/banner shown right after registering a new ESP32
  const [issuedToken, setIssuedToken] = useState<{ deviceName: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const refreshData = useCallback(async () => {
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

    const errors = [
      devRes.error ? `Devices: ${devRes.error.message}` : null,
      logRes.error ? `Telemetry logs: ${logRes.error.message}` : null,
      alertRes.error ? `Alerts: ${alertRes.error.message}` : null,
    ].filter((msg): msg is string => Boolean(msg));

    if (errors.length > 0) {
      const msg = errors.join(' | ');
      setQueryError(msg);
      toast.error(`Failed to refresh telemetry: ${msg}`);
    } else {
      setQueryError(null);
    }

    if (devRes.data) setDevices(devRes.data as SupabaseDeviceSummary[]);
    if (logRes.data) setLogs(logRes.data as SupabasePowerLog[]);
    if (alertRes.data) setAlerts(alertRes.data as SupabaseAlertRow[]);
  }, [supabase]);

  // Subscribe to Supabase Realtime for live alerts and incoming power_logs
  useEffect(() => {
    const channel = supabase
      .channel(`powerguard-realtime-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'alerts',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newAlert = payload.new as SupabaseAlertRow;
          setAlerts((prev) => [newAlert, ...prev]);
          toast.error(`${newAlert.alert_type}: ${newAlert.message}`, { duration: 8000 });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'power_logs',
        },
        (payload) => {
          const newLog = payload.new as SupabasePowerLog;
          setLogs((prev) => [newLog, ...prev].slice(0, 40));
          setDevices((prev) =>
            prev.map((d) =>
              d.id === newLog.device_id
                ? { ...d, is_online: true, last_seen_at: newLog.recorded_at }
                : d
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const trimmedMax = maxWattage.trim();
    const parsedMax = trimmedMax ? Number(trimmedMax) : null;
    if (trimmedMax && (parsedMax === null || !Number.isFinite(parsedMax) || parsedMax <= 0)) {
      toast.error('Max wattage threshold must be a positive number (or leave blank for no cap).');
      return;
    }

    setCreating(true);
    try {
      const plainToken = generatePlainDeviceToken();
      const tokenHash = await sha256Hex(plainToken);

      const { data, error } = await supabase
        .from('devices')
        .insert({
          user_id: userId,
          name: name.trim(),
          location: location.trim() || null,
          max_wattage: parsedMax,
          device_token_hash: tokenHash,
        })
        .select('id, user_id, name, location, max_wattage, is_online, last_seen_at, created_at')
        .single();

      if (error) throw error;

      setDevices((prev) => [data as SupabaseDeviceSummary, ...prev]);
      setIssuedToken({ deviceName: name.trim(), token: plainToken });
      setCopied(false);
      setName('');
      setLocation('');
      toast.success('ESP32 device registered. Copy the one-time token now.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to register device.';
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  const handleCopyToken = async () => {
    if (!issuedToken) return;
    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(issuedToken.token);
      setCopied(true);
      toast.success('Device token copied to clipboard.');
    } catch {
      toast.error('Unable to copy token automatically. Select and copy it manually.');
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    const { error } = await supabase
      .from('alerts')
      .update({ resolved: true })
      .eq('id', alertId);

    if (error) {
      toast.error(error.message);
      return;
    }
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, resolved: true } : a)));
    toast.success('Alert marked resolved.');
  };

  const handleDeleteDevice = async (deviceId: string) => {
    const { error } = await supabase.from('devices').delete().eq('id', deviceId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    setLogs((prev) => prev.filter((l) => l.device_id !== deviceId));
    setAlerts((prev) => prev.filter((a) => a.device_id !== deviceId));
    toast.success('Device removed.');
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/iot-monitor/login');
    router.refresh();
  };

  const chartData = useMemo(() => {
    return [...logs]
      .reverse()
      .map((l) => ({
        time: new Date(l.recorded_at).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        wattage: Number(l.power_watts),
        voltage: Number(l.voltage),
      }));
  }, [logs]);

  const latestLog = logs[0] || null;
  const unresolvedAlerts = alerts.filter((a) => !a.resolved);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
              <Zap className="h-4 w-4" />
              <span>PowerGuard Supabase Realtime IoT Monitor</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight mt-1">ESP32 Telemetry & Overload Guard</h1>
            <p className="text-xs text-slate-400">Signed in as {userEmail}</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/consumer/billing">
              <Button variant="outline" size="sm" className="border-slate-700">
                <Receipt className="h-4 w-4 mr-1.5 text-emerald-400" />
                TNPDCL e-Bill Predictor
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={refreshData} className="border-slate-700">
              Refresh
            </Button>
            <Button variant="destructive" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-1.5" />
              Sign Out
            </Button>
          </div>
        </div>

        {/* Supabase query error banner */}
        {queryError && (
          <Card className="border-amber-500/50 bg-amber-950/30">
            <CardContent className="py-3 px-4 flex items-center gap-2 text-sm text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span>Supabase query error: {queryError}</span>
            </CardContent>
          </Card>
        )}

        {/* One-time plain-text token banner */}
        {issuedToken && (
          <Card className="border-emerald-500/50 bg-emerald-950/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-emerald-300 flex items-center gap-2">
                <Cpu className="h-4 w-4" />
                One-Time Device Token for &ldquo;{issuedToken.deviceName}&rdquo;
              </CardTitle>
              <CardDescription className="text-emerald-200/80">
                Copy this plain-text token into your ESP32 firmware&apos;s <code className="font-mono">x-device-token</code> header now. Only its SHA-256 hash is stored in PostgreSQL; it will never be shown again.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <code className="flex-1 bg-slate-950 border border-emerald-700/60 rounded px-3 py-2 font-mono text-sm text-emerald-300 select-all">
                {issuedToken.token}
              </code>
              <Button onClick={handleCopyToken} className="bg-emerald-600 hover:bg-emerald-500">
                {copied ? <Check className="h-4 w-4 mr-1.5" /> : <Copy className="h-4 w-4 mr-1.5" />}
                {copied ? 'Copied' : 'Copy Token'}
              </Button>
              <Button variant="ghost" onClick={() => setIssuedToken(null)}>
                Dismiss
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Live Overload Alerts Feed */}
        {unresolvedAlerts.length > 0 && (
          <Card className="border-red-500/50 bg-red-950/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-red-400 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Active Overload & Device Alerts ({unresolvedAlerts.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {unresolvedAlerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-red-500/30 bg-slate-950/80 p-3 text-sm"
                >
                  <div>
                    <Badge variant="destructive" className="mr-2">
                      {alert.alert_type}
                    </Badge>
                    <span>{alert.message}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-slate-700 shrink-0"
                    onClick={() => handleResolveAlert(alert.id)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                    Resolve
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Live Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader className="pb-1">
              <CardDescription>Registered Devices</CardDescription>
              <CardTitle className="text-3xl">{devices.length}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-400">
              {devices.filter((d) => d.is_online).length} currently online
            </CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800">
            <CardHeader className="pb-1">
              <CardDescription>Latest Voltage</CardDescription>
              <CardTitle className="text-3xl text-sky-400">
                {latestLog ? `${Number(latestLog.voltage).toFixed(1)} V` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-400">Live ESP32 telemetry</CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800">
            <CardHeader className="pb-1">
              <CardDescription>Latest Current</CardDescription>
              <CardTitle className="text-3xl text-emerald-400">
                {latestLog ? `${Number(latestLog.current_amps).toFixed(2)} A` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-400">Line draw</CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800">
            <CardHeader className="pb-1">
              <CardDescription>Latest Power</CardDescription>
              <CardTitle className="text-3xl text-amber-400">
                {latestLog ? `${Number(latestLog.power_watts).toFixed(1)} W` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-400">
              Unresolved alerts: {unresolvedAlerts.length}
            </CardContent>
          </Card>
        </div>

        {/* Registration + Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald-400" />
                Register New ESP32 Device
              </CardTitle>
              <CardDescription className="text-slate-400">
                Set an overload threshold (W). Generates a one-time API token hashed before storage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRegisterDevice} className="space-y-3">
                <div>
                  <Label htmlFor="dev-name">Device Name</Label>
                  <Input
                    id="dev-name"
                    required
                    placeholder="Main Panel PZEM-004T"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="bg-slate-950 border-slate-700"
                  />
                </div>
                <div>
                  <Label htmlFor="dev-loc">Location</Label>
                  <Input
                    id="dev-loc"
                    placeholder="Utility Room / Distribution Board"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="bg-slate-950 border-slate-700"
                  />
                </div>
                <div>
                  <Label htmlFor="dev-maxw">Max Wattage Threshold (W)</Label>
                  <Input
                    id="dev-maxw"
                    type="number"
                    min="1"
                    step="1"
                    value={maxWattage}
                    onChange={(e) => setMaxWattage(e.target.value)}
                    className="bg-slate-950 border-slate-700"
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-500"
                  disabled={creating}
                >
                  {creating ? 'Registering...' : 'Register Device & Generate Token'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-400" />
                Recent Power & Voltage Telemetry
              </CardTitle>
              <CardDescription className="text-slate-400">
                Real-time stream updated via Supabase Realtime <code className="font-mono">power_logs</code>
              </CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-slate-400">
                  No telemetry ingested yet. Register a device and POST readings to <code className="font-mono ml-1">/functions/v1/ingest-telemetry</code>.
                </div>
              ) : (
                <LineChartComponent
                  data={chartData}
                  xKey="time"
                  lines={[
                    { key: 'wattage', color: '#f59e0b', label: 'Power (W)' },
                    { key: 'voltage', color: '#38bdf8', label: 'Voltage (V)' },
                  ]}
                  height={230}
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Devices + Recent Logs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-base">Your Devices</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Max Load</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {devices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-slate-400">
                        No devices registered yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    devices.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell>
                          <div className="font-medium">{d.name}</div>
                          <div className="text-xs text-slate-400">{d.location || 'Unspecified'}</div>
                        </TableCell>
                        <TableCell>{d.max_wattage ? `${d.max_wattage} W` : 'No cap'}</TableCell>
                        <TableCell>
                          <Badge variant={d.is_online ? 'default' : 'secondary'}>
                            {d.is_online ? 'ONLINE' : 'OFFLINE'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteDevice(d.id)}
                          >
                            <Trash2 className="h-4 w-4 text-red-400" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-base">Latest Telemetry Logs</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead className="text-right">Voltage</TableHead>
                    <TableHead className="text-right">Current</TableHead>
                    <TableHead className="text-right">Power</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.slice(0, 8).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs text-slate-400">
                        {new Date(l.recorded_at).toLocaleTimeString()}
                      </TableCell>
                      <TableCell className="text-right">{Number(l.voltage).toFixed(1)} V</TableCell>
                      <TableCell className="text-right">{Number(l.current_amps).toFixed(2)} A</TableCell>
                      <TableCell className="text-right font-semibold text-amber-400">
                        {Number(l.power_watts).toFixed(1)} W
                      </TableCell>
                    </TableRow>
                  ))}
                  {logs.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-slate-400">
                        Awaiting ESP32 telemetry readings.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
