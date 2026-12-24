import request from 'supertest';
import jwt from 'jsonwebtoken';
import { RiskLevel, ReadingProvenance, ReadingSource } from '@prisma/client';
import app from '../app';
import config from '../config';
import prisma from '../config/database';
import { aiService } from '../services/ai.service';
import { mapAiRiskLevel, readingProcessor } from '../services/realtime/ReadingProcessor';

describe('ReadingProcessor & REST Telemetry Ingestion', () => {
  const officerToken = jwt.sign(
    { id: 'officer-1', email: 'officer@powerguard.io', role: 'UTILITY_OFFICER' },
    config.jwt.secret,
    { expiresIn: '15m' }
  );

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps heterogeneous AI risk_level labels to valid Prisma RiskLevel enums', () => {
    expect(mapAiRiskLevel('Low')).toBe(RiskLevel.LOW);
    expect(mapAiRiskLevel('Normal')).toBe(RiskLevel.LOW);
    expect(mapAiRiskLevel('Moderate')).toBe(RiskLevel.MODERATE);
    expect(mapAiRiskLevel('Suspicious')).toBe(RiskLevel.HIGH);
    expect(mapAiRiskLevel('High Risk')).toBe(RiskLevel.HIGH);
    expect(mapAiRiskLevel('CRITICAL')).toBe(RiskLevel.CRITICAL);
    expect(mapAiRiskLevel('unknown_label')).toBe(RiskLevel.MODERATE);
  });

  it('persists cumulativeEnergyKwh and maps AI "Suspicious" risk_level without Prisma enum errors', async () => {
    jest.spyOn(prisma.meter, 'findUnique').mockResolvedValue({
      id: 'meter-1',
      consumerId: 'cons-1',
      type: 'RESIDENTIAL',
      latitude: 13.08,
      longitude: 80.27,
      consumer: { userId: 'user-1' },
    } as any);
    jest.spyOn(prisma.meter, 'update').mockResolvedValue({} as any);
    jest.spyOn(prisma.meterReading, 'findFirst').mockResolvedValue(null);
    const readingCreateSpy = jest.spyOn(prisma.meterReading, 'create').mockResolvedValue({
      id: 'reading-1',
      meterId: 'meter-1',
      value: 1.4,
      cumulativeKwh: 325.75,
    } as any);
    jest.spyOn(aiService, 'predictTheft').mockResolvedValue({
      risk_level: 'Suspicious',
      confidence: 0.91,
      explanation: 'Sudden spike',
    });
    const theftCreateSpy = jest.spyOn(prisma.theftPrediction, 'create').mockResolvedValue({} as any);
    const readingUpdateSpy = jest.spyOn(prisma.meterReading, 'update').mockResolvedValue({} as any);
    const alertCreateSpy = jest.spyOn(prisma.alert, 'create').mockResolvedValue({
      id: 'alert-1',
      status: 'NEW',
      createdAt: new Date(),
    } as any);

    await readingProcessor.process({
      serialNumber: 'PZEM-001',
      value: 1.4,
      cumulativeEnergyKwh: 325.75,
      voltage: 230,
      current: 6.1,
      powerFactor: 0.95,
      frequency: 50,
      provenance: 'LIVE',
      timestamp: '2026-07-10T10:00:00.000Z',
    });

    expect(readingCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cumulativeKwh: 325.75,
          provenance: ReadingProvenance.LIVE,
          source: ReadingSource.SMART_METER,
        }),
      })
    );
    expect(theftCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          riskLevel: RiskLevel.HIGH,
          probability: 0.91,
        }),
      })
    );
    expect(readingUpdateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'reading-1' },
        data: { isAnomaly: true },
      })
    );
    expect(alertCreateSpy).toHaveBeenCalledTimes(1);
  });

  it('drops payloads with negative cumulativeKwh or invalid timestamp before touching meter state', async () => {
    jest.spyOn(prisma.meter, 'findUnique').mockResolvedValue({
      id: 'meter-1',
      consumerId: 'cons-1',
      type: 'RESIDENTIAL',
      latitude: 13.08,
      longitude: 80.27,
      consumer: { userId: 'user-1' },
    } as any);
    const meterUpdateSpy = jest.spyOn(prisma.meter, 'update').mockResolvedValue({} as any);
    const readingCreateSpy = jest.spyOn(prisma.meterReading, 'create').mockResolvedValue({} as any);

    await readingProcessor.process({
      serialNumber: 'PZEM-001',
      value: 1.2,
      cumulativeKwh: -5,
    });
    await readingProcessor.process({
      serialNumber: 'PZEM-001',
      value: 1.2,
      cumulativeKwh: 10,
      timestamp: 'not-a-date',
    });

    expect(meterUpdateSpy).not.toHaveBeenCalled();
    expect(readingCreateSpy).not.toHaveBeenCalled();
  });

  it('forwards cumulativeEnergyKwh, provenance, and source in POST /api/meters/reading and rejects invalid inputs', async () => {
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'officer-1',
      email: 'officer@powerguard.io',
      firstName: 'Field',
      lastName: 'Officer',
      status: 'ACTIVE',
      roles: [{ name: 'UTILITY_OFFICER' }],
    } as any);
    const processSpy = jest.spyOn(readingProcessor, 'process').mockResolvedValue();

    const ok = await request(app)
      .post('/api/meters/reading')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        serialNumber: 'PZEM-001',
        value: 1.45,
        cumulativeEnergyKwh: 412.5,
        provenance: 'CACHED',
        source: 'CACHED',
        timestamp: '2026-07-10T10:00:00.000Z',
      });

    expect(ok.status).toBe(201);
    expect(processSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        serialNumber: 'PZEM-001',
        value: 1.45,
        cumulativeKwh: 412.5,
        cumulativeEnergyKwh: 412.5,
        provenance: 'CACHED',
        source: 'CACHED',
      })
    );

    const badCumulative = await request(app)
      .post('/api/meters/reading')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ serialNumber: 'PZEM-001', value: 1.45, cumulativeKwh: -1 });
    expect(badCumulative.status).toBe(400);

    const badTs = await request(app)
      .post('/api/meters/reading')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ serialNumber: 'PZEM-001', value: 1.45, timestamp: 'bad-timestamp' });
    expect(badTs.status).toBe(400);
  });

  it('auto-creates an OPEN incident and promotes bypass telemetry in ReadingProcessor when AI returns null', async () => {
    jest.spyOn(prisma.meter, 'findUnique').mockResolvedValue({
      id: 'meter-bypass-1',
      consumerId: 'cons-1',
      type: 'RESIDENTIAL',
      latitude: 13.0827,
      longitude: 80.2707,
      consumer: { userId: 'user-admin-1' },
    } as any);
    jest.spyOn(prisma.meter, 'update').mockResolvedValue({} as any);
    jest.spyOn(prisma.meterReading, 'findFirst').mockResolvedValue(null);
    jest.spyOn(prisma.meterReading, 'create').mockResolvedValue({ id: 'rdg-bypass-1' } as any);
    jest.spyOn(prisma.meterReading, 'update').mockResolvedValue({} as any);
    jest.spyOn(prisma.theftPrediction, 'create').mockResolvedValue({ id: 'pred-1' } as any);
    jest.spyOn(prisma.alert, 'create').mockResolvedValue({
      id: 'alert-bypass-1',
      status: 'NEW',
      createdAt: new Date(),
    } as any);
    const incidentCreateSpy = jest
      .spyOn(prisma.incident, 'create')
      .mockResolvedValue({ id: 'inc-bypass-1', status: 'OPEN', priority: 'CRITICAL' } as any);

    const { aiService } = await import('../services/ai.service');
    jest.spyOn(aiService, 'predictTheft').mockResolvedValue(null);

    await readingProcessor.process({
      serialNumber: 'MTR-001',
      value: 11.5,
      voltage: 230.1,
      current: 0.09,
      powerFactor: 0.42,
      frequency: 50,
      provenance: 'SIMULATED',
      dataSource: 'SIMULATOR_THEFT',
    });

    expect(incidentCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          alertId: 'alert-bypass-1',
          priority: 'CRITICAL',
          status: 'OPEN',
          creatorId: 'user-admin-1',
        }),
      })
    );
  });

  it('accepts POST /api/ingest with x-api-key, upserts missing simulated meter, and forwards to readingProcessor', async () => {
    jest.spyOn(prisma.meter, 'findUnique').mockResolvedValue(null);
    jest.spyOn(prisma.consumerProfile, 'findFirst').mockResolvedValue({ id: 'cons-1', areaId: 'area-1' } as any);
    const meterCreateSpy = jest.spyOn(prisma.meter, 'create').mockResolvedValue({ id: 'meter-sim-1' } as any);
    const processSpy = jest.spyOn(readingProcessor, 'process').mockResolvedValue();

    const unauth = await request(app).post('/api/ingest').send({ meterId: 'MTR-001' });
    expect(unauth.status).toBe(401);

    const origKey = process.env.IOT_DEVICE_API_KEY;
    process.env.IOT_DEVICE_API_KEY = 'test-ingest-device-key';
    try {
      const res = await request(app)
        .post('/api/ingest')
        .set('x-api-key', 'test-ingest-device-key')
        .send({
          meterId: 'MTR-001',
          voltage: 230.4,
          current: 0.08,
          power: 8.1,
          powerFactor: 0.44,
          frequency: 50.0,
          cumulativeEnergyKwh: 120.5,
          dataSource: 'SIMULATOR_THEFT',
          isSimulated: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.meterId).toBe('MTR-001');
    } finally {
      if (origKey === undefined) delete process.env.IOT_DEVICE_API_KEY;
      else process.env.IOT_DEVICE_API_KEY = origKey;
    }
    expect(meterCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serialNumber: 'MTR-001',
          latitude: 13.0827,
          longitude: 80.2707,
        }),
      })
    );
    expect(processSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        serialNumber: 'MTR-001',
        value: 8.1,
        current: 0.08,
        provenance: 'SIMULATED',
        dataSource: 'SIMULATOR_THEFT',
      })
    );
  });
});
