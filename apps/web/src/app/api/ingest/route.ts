import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getExpressBackendUrl } from '@/lib/backend-proxy';
import { saveReadingToFirestore } from '@/lib/firestore-service';
import type { FirestoreReading, DataSource } from '@/lib/firestore-schema';

const IngestPayloadSchema = z.object({
  meterId: z.string().min(1, 'Meter ID is required'),
  consumerId: z.string().optional(),
  voltage: z.number().min(100, 'Voltage too low (<100V)').max(350, 'Voltage too high (>350V)'),
  current: z.number().min(0, 'Current cannot be negative').max(150, 'Current exceeds 150A limit'),
  power: z.number().min(0, 'Power cannot be negative').max(50000, 'Power exceeds 50kW limit'),
  powerFactor: z.number().min(0, 'Power factor minimum 0.0').max(1.0, 'Power factor maximum 1.0'),
  frequency: z.number().min(45, 'Frequency out of range (<45Hz)').max(65, 'Frequency out of range (>65Hz)').default(50.0),
  cumulativeEnergyKwh: z.number().min(0, 'Cumulative energy cannot be negative').default(0),
  timestamp: z.string().optional(),
  dataSource: z.enum(['ESP32_PZEM004T', 'SIMULATOR_NORMAL', 'SIMULATOR_THEFT', 'BENCHMARK']).default('ESP32_PZEM004T'),
  isSimulated: z.boolean().default(false),
  metadata: z.object({
    firmwareVersion: z.string().optional(),
    wifiRssi: z.number().optional(),
    sensorStatus: z.string().optional(),
  }).optional(),
});

function getConfiguredIngestKeys(): Set<string> {
  const keys = new Set<string>();
  const primary = (process.env.IOT_DEVICE_API_KEY || '').trim();
  if (primary) keys.add(primary);

  for (const entry of (process.env.IOT_DEVICE_API_KEYS || '').split(',')) {
    const trimmed = entry.trim();
    if (trimmed) keys.add(trimmed);
  }

  if (process.env.NODE_ENV !== 'production') {
    const simKey = (process.env.SIMULATOR_API_KEY || '').trim();
    if (simKey) keys.add(simKey);
  }

  return keys;
}

export async function POST(req: NextRequest) {
  try {
    // 1. Device Authentication
    const apiKey =
      req.headers.get('x-api-key') ||
      req.headers.get('authorization')?.replace('Bearer ', '') ||
      new URL(req.url).searchParams.get('apiKey');

    const configuredKeys = getConfiguredIngestKeys();
    const allowLocalBypass =
      process.env.NODE_ENV !== 'production' && process.env.ALLOW_LOCAL_INGEST_BYPASS === 'true';

    // Always enforce API key auth in production; only allow bypass in local dev when explicitly opted in
    if (!allowLocalBypass && (!apiKey || !configuredKeys.has(apiKey))) {
      return NextResponse.json(
        {
          error: 'Unauthorized',
          message: 'Valid x-api-key header or Bearer token required for smart meter ingestion.',
        },
        { status: 401 }
      );
    }

    // 2. Validate Payload
    const body = await req.json();
    const parseResult = IngestPayloadSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Malformed or out-of-range sensor reading',
          validationErrors: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parseResult.data;
    const parsedTime = data.timestamp ? new Date(data.timestamp) : new Date();
    if (Number.isNaN(parsedTime.getTime())) {
      return NextResponse.json(
        { error: 'Malformed timestamp', validationErrors: { timestamp: ['Invalid ISO timestamp'] } },
        { status: 400 }
      );
    }
    const readingTimestamp = parsedTime.toISOString();

    const readingRecord: FirestoreReading = {
      meterId: data.meterId,
      consumerId: data.consumerId,
      timestamp: readingTimestamp,
      voltage: parseFloat(data.voltage.toFixed(2)),
      current: parseFloat(data.current.toFixed(3)),
      power: parseFloat(data.power.toFixed(2)),
      cumulativeEnergyKwh: parseFloat(data.cumulativeEnergyKwh.toFixed(4)),
      frequency: parseFloat(data.frequency.toFixed(2)),
      powerFactor: parseFloat(data.powerFactor.toFixed(3)),
      apparentPowerKva: parseFloat(((data.voltage * data.current) / 1000.0).toFixed(3)),
      dataSource: data.dataSource as DataSource,
      isSimulated: data.isSimulated || data.dataSource.startsWith('SIMULATOR'),
      validationStatus: 'VALID',
      metadata: data.metadata,
    };

    // 3. Save Reading to Firestore
    const saveResult = await saveReadingToFirestore(readingRecord);

    // 4. Automatically trigger ML Anomaly Detection
    let anomalyResult = {
      isAnomaly: false,
      anomalyScore: 0.05,
      riskLevel: 'NORMAL',
    };

    try {
      const baseUrl = req.nextUrl.origin;
      const predictRes = await fetch(`${baseUrl}/api/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meterId: data.meterId,
          consumerId: data.consumerId,
          voltage: data.voltage,
          current: data.current,
          power: data.power,
          powerFactor: data.powerFactor,
          frequency: data.frequency,
          cumulativeEnergyKwh: data.cumulativeEnergyKwh,
          timestamp: readingTimestamp,
        }),
      });

      if (predictRes.ok) {
        const pData = await predictRes.json();
        anomalyResult = {
          isAnomaly: Boolean(pData.isAnomaly),
          anomalyScore: pData.anomalyScore,
          riskLevel: pData.riskLevel,
        };
      }
    } catch (err) {
      console.warn('[Ingest] Prediction trigger warning:', err);
    }

    // 5. Bridge reading + inference to Express backend (/api/ingest) when reachable
    let bridgeStatus: 'forwarded' | 'skipped' | 'offline' = 'skipped';
    const expressUrl = getExpressBackendUrl();
    if (expressUrl && expressUrl !== req.nextUrl.origin) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        const bridgeHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        const bridgeKey = apiKey || process.env.IOT_DEVICE_API_KEY || '';
        if (bridgeKey) {
          bridgeHeaders['x-api-key'] = bridgeKey;
        }
        const bridgeRes = await fetch(`${expressUrl}/api/ingest`, {
          method: 'POST',
          headers: bridgeHeaders,
          body: JSON.stringify({
            ...data,
            timestamp: readingTimestamp,
            isSimulated: readingRecord.isSimulated,
            mlInference: anomalyResult,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        bridgeStatus = bridgeRes.ok ? 'forwarded' : 'offline';
      } catch {
        bridgeStatus = 'offline';
      }
    }

    return NextResponse.json(
      {
        status: 'success',
        readingId: saveResult.id,
        meterId: data.meterId,
        timestamp: readingTimestamp,
        validationStatus: 'VALID',
        isSimulated: readingRecord.isSimulated,
        mlInference: anomalyResult,
        bridgeStatus,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Ingestion error:', error);
    return NextResponse.json(
      { error: 'Internal ingestion error', message: error?.message || 'Unknown error' },
      { status: 500 }
    );
  }
}
