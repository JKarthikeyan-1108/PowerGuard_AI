import { withSupabase } from 'npm:@supabase/server@1';

type TelemetryProvenance = 'LIVE' | 'SIMULATED' | 'CACHED';

interface TelemetryPayload {
  voltage: number;
  current_amps: number;
  power_watts: number;
  cumulative_kwh?: number;
  frequency?: number;
  power_factor?: number;
  provenance: TelemetryProvenance;
}

const VALID_PROVENANCE = new Set<TelemetryProvenance>(['LIVE', 'SIMULATED', 'CACHED']);
const OVERLOAD_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_POWER_WATTS = 999999.99; // Matches SQL numeric(8, 2) max value

async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isFiniteNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function parseTelemetryPayload(input: unknown): TelemetryPayload | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;

  if (
    !isFiniteNumberInRange(record.voltage, 0, 500) ||
    !isFiniteNumberInRange(record.current_amps, 0, 200) ||
    !isFiniteNumberInRange(record.power_watts, 0, MAX_POWER_WATTS)
  ) {
    return null;
  }

  let cumulativeKwh: number | undefined;
  if (record.cumulative_kwh !== undefined) {
    if (!isFiniteNumberInRange(record.cumulative_kwh, 0, 999999999.999)) {
      return null;
    }
    cumulativeKwh = roundTo(record.cumulative_kwh, 3);
  }

  let frequency: number | undefined;
  if (record.frequency !== undefined) {
    if (!isFiniteNumberInRange(record.frequency, 30, 70)) {
      return null;
    }
    frequency = roundTo(record.frequency, 2);
  }

  let powerFactor: number | undefined;
  if (record.power_factor !== undefined) {
    if (!isFiniteNumberInRange(record.power_factor, 0, 1)) {
      return null;
    }
    powerFactor = roundTo(record.power_factor, 3);
  }

  let provenance: TelemetryProvenance = 'LIVE';
  if (record.provenance !== undefined) {
    if (
      typeof record.provenance !== 'string' ||
      !VALID_PROVENANCE.has(record.provenance as TelemetryProvenance)
    ) {
      return null;
    }
    provenance = record.provenance as TelemetryProvenance;
  }

  const powerWatts = roundTo(record.power_watts, 2);
  if (powerWatts > MAX_POWER_WATTS) {
    return null;
  }

  return {
    voltage: roundTo(record.voltage, 2),
    current_amps: roundTo(record.current_amps, 2),
    power_watts: powerWatts,
    cumulative_kwh: cumulativeKwh,
    frequency,
    power_factor: powerFactor,
    provenance,
  };
}

export default {
  fetch: withSupabase(
    {
      // Hardware ESP32 callers authenticate via custom `x-device-token` header verified below
      auth: 'none',
      cors: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers':
          'authorization, x-client-info, apikey, content-type, x-device-token',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
    },
    async (req, ctx) => {
      if (req.method !== 'POST') {
        return Response.json({ error: 'Method not allowed. Use POST.' }, { status: 405 });
      }

      const deviceToken = req.headers.get('x-device-token')?.trim();
      if (!deviceToken) {
        return Response.json({ error: 'Missing x-device-token header.' }, { status: 401 });
      }

      try {
        // Authenticate ESP32 via hashed device token BEFORE parsing/validating request JSON
        const tokenHash = await sha256Hex(deviceToken);
        const { data: device, error: deviceError } = await ctx.supabaseAdmin
          .from('devices')
          .select('id, user_id, name, max_wattage')
          .eq('device_token_hash', tokenHash)
          .maybeSingle();

        if (deviceError) {
          return Response.json({ error: 'Failed to verify device token.' }, { status: 500 });
        }

        if (!device) {
          return Response.json({ error: 'Invalid device token.' }, { status: 401 });
        }

        let rawBody: unknown;
        try {
          rawBody = await req.json();
        } catch {
          return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
        }

        const telemetry = parseTelemetryPayload(rawBody);
        if (!telemetry) {
          return Response.json(
            {
              error:
                'Invalid telemetry payload. Expected finite numeric { voltage (0..500), current_amps (0..200), power_watts (0..999999.99) } and valid optional PZEM-004T metrics.',
            },
            { status: 400 }
          );
        }

        const nowIso = new Date().toISOString();

        // Insert telemetry reading into public.power_logs
        const { data: logRow, error: logError } = await ctx.supabaseAdmin
          .from('power_logs')
          .insert({
            device_id: device.id,
            voltage: telemetry.voltage,
            current_amps: telemetry.current_amps,
            power_watts: telemetry.power_watts,
            cumulative_kwh: telemetry.cumulative_kwh ?? null,
            frequency: telemetry.frequency ?? null,
            power_factor: telemetry.power_factor ?? null,
            provenance: telemetry.provenance,
            recorded_at: nowIso,
          })
          .select('id, recorded_at')
          .single();

        if (logError) {
          return Response.json({ error: 'Failed to store telemetry reading.' }, { status: 500 });
        }

        // Update device online status and last_seen_at
        const { error: statusError } = await ctx.supabaseAdmin
          .from('devices')
          .update({
            is_online: true,
            last_seen_at: nowIso,
          })
          .eq('id', device.id);

        if (statusError) {
          return Response.json({ error: 'Failed to update device status.' }, { status: 500 });
        }

        // Automatic Overload Detection with 5-minute unresolved alert deduplication
        let overloadDetected = false;
        let alertId: string | null = null;
        let alertDeduplicated = false;
        let alertErrorOccurred = false;
        const maxWattage =
          device.max_wattage !== null && device.max_wattage !== undefined
            ? Number(device.max_wattage)
            : null;

        if (
          maxWattage !== null &&
          Number.isFinite(maxWattage) &&
          maxWattage > 0 &&
          telemetry.power_watts > maxWattage
        ) {
          overloadDetected = true;
          const cooldownSinceIso = new Date(Date.now() - OVERLOAD_COOLDOWN_MS).toISOString();

          const { data: recentAlert, error: recentAlertError } = await ctx.supabaseAdmin
            .from('alerts')
            .select('id')
            .eq('device_id', device.id)
            .eq('alert_type', 'OVERLOAD')
            .eq('resolved', false)
            .gte('created_at', cooldownSinceIso)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (recentAlertError) {
            console.error('[ingest-telemetry] Overload cooldown lookup error:', recentAlertError);
          }

          if (recentAlert?.id) {
            alertId = recentAlert.id;
            alertDeduplicated = true;
          } else {
            const alertMessage = `Device "${device.name}" exceeded configured max wattage (${telemetry.power_watts.toFixed(2)}W > ${maxWattage.toFixed(2)}W) at ${telemetry.voltage.toFixed(1)}V / ${telemetry.current_amps.toFixed(2)}A.`;

            const { data: alertRow, error: alertError } = await ctx.supabaseAdmin
              .from('alerts')
              .insert({
                user_id: device.user_id,
                device_id: device.id,
                alert_type: 'OVERLOAD',
                message: alertMessage,
                resolved: false,
              })
              .select('id')
              .single();

            if (alertError) {
              // Do not fail the already-persisted telemetry insert on secondary alert failure
              console.error('[ingest-telemetry] Failed to emit overload alert:', alertError);
              alertErrorOccurred = true;
            } else {
              alertId = alertRow?.id ?? null;
            }
          }
        }

        return Response.json(
          {
            status: 'ok',
            device_id: device.id,
            log_id: logRow.id,
            recorded_at: logRow.recorded_at,
            overload_detected: overloadDetected,
            alert_id: alertId,
            alert_deduplicated: alertDeduplicated,
            ...(alertErrorOccurred ? { alert_warning: 'Overload alert persistence failed.' } : {}),
          },
          { status: 200 }
        );
      } catch (err) {
        console.error('[ingest-telemetry] Unhandled error:', err);
        return Response.json({ error: 'Internal server error.' }, { status: 500 });
      }
    }
  ),
};
