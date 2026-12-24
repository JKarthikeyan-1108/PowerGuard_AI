import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { MeterStatus, MeterType } from '@prisma/client';
import prisma from '../../config/database';
import logger from '../../config/logger';
import { readingProcessor } from '../../services/realtime/ReadingProcessor';

const router = Router();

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

async function isAuthorizedIngestKey(rawKey?: string): Promise<boolean> {
  if (!rawKey) return false;
  if (getConfiguredIngestKeys().has(rawKey)) return true;

  try {
    const hashedKey = crypto.createHash('sha256').update(rawKey).digest('hex');
    const apiKeyRecord = await prisma.apiKey.findUnique({ where: { key: hashedKey } });
    if (!apiKeyRecord) return false;
    if (apiKeyRecord.expiresAt && apiKeyRecord.expiresAt < new Date()) return false;
    return true;
  } catch (err) {
    logger.warn(`[IngestRoute] ApiKey lookup warning: ${(err as Error).message}`);
    return false;
  }
}

router.post('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const rawKey =
      (req.headers['x-api-key'] as string | undefined) ||
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined);

    const authorized = await isAuthorizedIngestKey(rawKey);
    if (!authorized) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized: valid x-api-key required',
      });
      return;
    }

    const body = req.body ?? {};
    const meterId = typeof body.meterId === 'string' ? body.meterId.trim() : '';
    const voltage = Number(body.voltage);
    const current = Number(body.current);
    const power = Number(body.power);
    const powerFactor = body.powerFactor !== undefined ? Number(body.powerFactor) : 0.95;
    const frequency = body.frequency !== undefined ? Number(body.frequency) : 50;
    const cumulativeEnergyKwh =
      body.cumulativeEnergyKwh !== undefined
        ? Number(body.cumulativeEnergyKwh)
        : body.cumulativeKwh !== undefined
          ? Number(body.cumulativeKwh)
          : undefined;
    const dataSource = typeof body.dataSource === 'string' ? body.dataSource : undefined;
    const isSimulated =
      Boolean(body.isSimulated) || Boolean(dataSource && dataSource.startsWith('SIMULATOR'));

    if (!meterId || !Number.isFinite(voltage) || !Number.isFinite(current) || !Number.isFinite(power)) {
      res.status(400).json({
        success: false,
        error: 'meterId, voltage, current, and power are required numeric fields',
      });
      return;
    }

    if (body.timestamp !== undefined && Number.isNaN(new Date(body.timestamp).getTime())) {
      res.status(400).json({
        success: false,
        error: 'Invalid ISO timestamp',
      });
      return;
    }

    // Ensure the target meter exists in Prisma (auto-register simulated meters in Chennai for demo flows)
    try {
      const existingMeter = await prisma.meter.findUnique({
        where: { serialNumber: meterId },
        select: { id: true, latitude: true, longitude: true },
      });

      if (!existingMeter) {
        const defaultConsumer = await prisma.consumerProfile.findFirst({
          select: { id: true, areaId: true },
        });
        await prisma.meter.create({
          data: {
            serialNumber: meterId,
            type: MeterType.RESIDENTIAL,
            status: MeterStatus.ACTIVE,
            consumerId: defaultConsumer?.id,
            latitude: 13.0827,
            longitude: 80.2707,
          },
        });
      } else if (existingMeter.latitude == null || existingMeter.longitude == null) {
        await prisma.meter.update({
          where: { id: existingMeter.id },
          data: {
            latitude: 13.0827,
            longitude: 80.2707,
          },
        });
      }
    } catch (meterSyncErr) {
      logger.warn(`[IngestRoute] Meter auto-ensure skipped: ${(meterSyncErr as Error).message}`);
    }

    await readingProcessor.process({
      serialNumber: meterId,
      value: power,
      cumulativeEnergyKwh,
      voltage,
      current,
      powerFactor,
      frequency,
      timestamp: typeof body.timestamp === 'string' ? body.timestamp : undefined,
      provenance: isSimulated ? 'SIMULATED' : 'LIVE',
      dataSource,
      mlInference: body.mlInference,
    });

    res.status(201).json({
      success: true,
      status: 'success',
      meterId,
      timestamp: body.timestamp || new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
