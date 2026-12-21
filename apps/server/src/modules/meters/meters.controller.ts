import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../middleware/authenticate';
import { metersService } from './meters.service';
import { readingProcessor } from '../../services/realtime/ReadingProcessor';

export class MetersController {
  async getMeters(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const result = await metersService.getMeters(req.query as Record<string, string>);
      res.json({ success: true, data: result.meters, pagination: result.pagination });
    } catch (error) {
      next(error);
    }
  }

  async getMeterReadings(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const readings = await metersService.getMeterReadings(req.params.id as string, req.query as Record<string, string>, req.user!);
      res.json({ success: true, data: readings });
    } catch (error) {
      next(error);
    }
  }

  async updateMeterStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const meter = await metersService.updateMeterStatus(req.params.id as string, req.body, req.user!);
      res.json({ success: true, data: meter });
    } catch (error) {
      next(error);
    }
  }

  async ingestReading(req: any, res: Response, next: NextFunction) {
    try {
      const {
        serialNumber,
        value,
        cumulativeKwh,
        energy,
        cumulativeEnergyKwh,
        voltage,
        current,
        powerFactor,
        frequency,
        timestamp,
        provenance,
        source,
      } = req.body ?? {};

      if (!serialNumber || value === undefined) {
        res.status(400).json({ success: false, error: 'serialNumber and value are required' });
        return;
      }

      const parsedValue = Number(value);
      const rawCumulative = cumulativeKwh ?? energy ?? cumulativeEnergyKwh;
      const parsedCumulative = rawCumulative !== undefined ? Number(rawCumulative) : undefined;

      if (!Number.isFinite(parsedValue) || parsedValue < 0) {
        res.status(400).json({ success: false, error: 'value must be a finite non-negative number' });
        return;
      }

      if (parsedCumulative !== undefined && (!Number.isFinite(parsedCumulative) || parsedCumulative < 0)) {
        res.status(400).json({ success: false, error: 'cumulativeKwh must be a finite non-negative number' });
        return;
      }

      if (timestamp !== undefined && Number.isNaN(new Date(timestamp).getTime())) {
        res.status(400).json({ success: false, error: 'Invalid reading timestamp' });
        return;
      }

      await readingProcessor.process({
        serialNumber,
        value: parsedValue,
        cumulativeKwh: parsedCumulative,
        energy: energy !== undefined ? Number(energy) : undefined,
        cumulativeEnergyKwh: cumulativeEnergyKwh !== undefined ? Number(cumulativeEnergyKwh) : undefined,
        voltage: voltage !== undefined ? Number(voltage) : undefined,
        current: current !== undefined ? Number(current) : undefined,
        powerFactor: powerFactor !== undefined ? Number(powerFactor) : undefined,
        frequency: frequency !== undefined ? Number(frequency) : undefined,
        timestamp,
        provenance,
        source,
      });
      res.status(201).json({ success: true, message: 'Reading ingested and processed successfully' });
    } catch (error) {
      next(error);
    }
  }
}

export const metersController = new MetersController();
