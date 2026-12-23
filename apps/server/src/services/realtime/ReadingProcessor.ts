import {
  ReadingSource,
  ReadingProvenance,
  MeterStatus,
  AlertType,
  AlertSeverity,
  AlertStatus,
  RiskLevel,
  IncidentPriority,
  IncidentStatus,
} from '@prisma/client';
import prisma from '../../config/database';
import logger from '../../config/logger';
import { getIO } from '../../socket';
import { aiService } from '../ai.service';
import { pushService } from '../push.service';
import { socketService } from '../socket.service';

export interface ReadingPayload {
  serialNumber: string;
  value: number;
  cumulativeKwh?: number;
  energy?: number;
  cumulativeEnergyKwh?: number;
  voltage?: number;
  current?: number;
  powerFactor?: number;
  frequency?: number;
  timestamp?: string;
  provenance?: 'LIVE' | 'SIMULATED' | 'CACHED';
  source?: ReadingSource;
  dataSource?: string;
  mlInference?: {
    isAnomaly?: boolean;
    anomalyScore?: number;
    riskLevel?: string;
    explanation?: string;
  };
}

const AI_RISK_LEVEL_MAP: Record<string, RiskLevel> = {
  LOW: RiskLevel.LOW,
  NORMAL: RiskLevel.LOW,
  SAFE: RiskLevel.LOW,
  'LOW RISK': RiskLevel.LOW,
  MODERATE: RiskLevel.MODERATE,
  MEDIUM: RiskLevel.MODERATE,
  'MEDIUM RISK': RiskLevel.MODERATE,
  WARNING: RiskLevel.MODERATE,
  HIGH: RiskLevel.HIGH,
  'HIGH RISK': RiskLevel.HIGH,
  SUSPICIOUS: RiskLevel.HIGH,
  ANOMALY: RiskLevel.HIGH,
  CRITICAL: RiskLevel.CRITICAL,
  SEVERE: RiskLevel.CRITICAL,
  'CRITICAL RISK': RiskLevel.CRITICAL,
  THEFT: RiskLevel.CRITICAL,
};

/**
 * Normalizes heterogeneous AI risk_level strings to Prisma's RiskLevel enum so
 * persistence never throws a Prisma validation error on non-canonical labels.
 */
export function mapAiRiskLevel(rawRiskLevel?: string | null): RiskLevel {
  const normalized = (rawRiskLevel || '').trim().toUpperCase().replace(/[_-]+/g, ' ');
  return AI_RISK_LEVEL_MAP[normalized] ?? RiskLevel.MODERATE;
}

export class ReadingProcessor {
  // Simple buffer for batch inserts if we wanted to batch. 
  // For immediate real-time, we will do single inserts but wrapped efficiently.
  
  public async process(payload: ReadingPayload) {
    try {
      const meter = await prisma.meter.findUnique({
        where: { serialNumber: payload.serialNumber },
        select: {
          id: true,
          consumerId: true,
          type: true,
          latitude: true,
          longitude: true,
          consumer: { select: { userId: true } },
        }
      });

      if (!meter) {
        logger.warn(`[ReadingProcessor] Unknown meter: ${payload.serialNumber}`);
        return;
      }

      const cumulativeKwh = payload.cumulativeKwh ?? payload.energy ?? payload.cumulativeEnergyKwh ?? undefined;
      const readingTimestamp = payload.timestamp ? new Date(payload.timestamp) : new Date();

      // Data Validation: exclude invalid readings before storage or meter state updates
      if (
        (payload.voltage !== undefined && (!Number.isFinite(payload.voltage) || payload.voltage < 0 || payload.voltage > 500)) ||
        (payload.current !== undefined && (!Number.isFinite(payload.current) || payload.current < 0 || payload.current > 200)) ||
        (payload.frequency !== undefined && (!Number.isFinite(payload.frequency) || payload.frequency < 30 || payload.frequency > 70)) ||
        (payload.powerFactor !== undefined && (!Number.isFinite(payload.powerFactor) || payload.powerFactor < 0 || payload.powerFactor > 1)) ||
        !Number.isFinite(payload.value) ||
        payload.value < 0 ||
        (cumulativeKwh !== undefined && (!Number.isFinite(cumulativeKwh) || cumulativeKwh < 0)) ||
        Number.isNaN(readingTimestamp.getTime())
      ) {
        logger.warn(`[ReadingProcessor] Invalid reading dropped for meter ${payload.serialNumber}: ${JSON.stringify(payload)}`);
        return;
      }

      // Update meter to ONLINE if it wasn't
      await prisma.meter.update({
        where: { id: meter.id },
        data: { status: MeterStatus.ACTIVE }
      });

      const provenance: ReadingProvenance =
        payload.provenance === 'SIMULATED'
          ? ReadingProvenance.SIMULATED
          : payload.provenance === 'CACHED'
          ? ReadingProvenance.CACHED
          : ReadingProvenance.LIVE;
      const source: ReadingSource =
        payload.source ||
        (provenance === ReadingProvenance.SIMULATED
          ? ReadingSource.ESTIMATED
          : provenance === ReadingProvenance.CACHED
          ? ReadingSource.CACHED
          : ReadingSource.SMART_METER);

      // Deduplicate identical cumulative reading timestamp within the same meter stream
      const existingDuplicate = await prisma.meterReading.findFirst({
        where: {
          meterId: meter.id,
          timestamp: readingTimestamp,
          provenance,
          ...(cumulativeKwh !== undefined ? { cumulativeKwh } : { value: payload.value }),
        },
        select: { id: true },
      });

      // Insert Reading (flagging duplicates rather than silently inflating counters)
      const reading = await prisma.meterReading.create({
        data: {
          meterId: meter.id,
          value: payload.value,
          cumulativeKwh,
          voltage: payload.voltage,
          current: payload.current,
          powerFactor: payload.powerFactor,
          frequency: payload.frequency,
          timestamp: readingTimestamp,
          source,
          provenance,
          isDuplicate: Boolean(existingDuplicate),
          isAnomaly: false, // Update below if theft is detected
        }
      });

      // AI ENGINE: Theft Detection
      // Assuming defaults for missing payload data to hit AI engine
      const aiResult = await aiService.predictTheft(
        payload.serialNumber, 
        payload.voltage || 230, 
        payload.current || 10, 
        payload.powerFactor || 0.95, 
        payload.frequency || 50, 
        payload.value
      );

      // Deterministic bypass/overload heuristic fallback when AI service is unavailable
      // or when bridge forwarded a positive ML inference / simulator theft signal
      const isBypassTelemetry =
        payload.current !== undefined &&
        payload.current < 0.25 &&
        (payload.voltage ?? 230) >= 200 &&
        (payload.powerFactor ?? 1) < 0.65;
      const hasBridgeAnomaly = Boolean(payload.mlInference?.isAnomaly);
      const isSimulatorTheft = payload.dataSource === 'SIMULATOR_THEFT';

      const effectiveAiResult =
        aiResult &&
        (mapAiRiskLevel(aiResult.risk_level) === RiskLevel.HIGH ||
          mapAiRiskLevel(aiResult.risk_level) === RiskLevel.CRITICAL ||
          (!isBypassTelemetry && !hasBridgeAnomaly && !isSimulatorTheft))
          ? aiResult
          : isBypassTelemetry || hasBridgeAnomaly || isSimulatorTheft
            ? {
                risk_level:
                  payload.mlInference?.riskLevel === 'HIGH_RISK' || isBypassTelemetry
                    ? 'High Risk'
                    : 'Suspicious',
                probability: 0.92,
                confidence: 0.92,
                explanation:
                  payload.mlInference?.explanation ||
                  (isBypassTelemetry
                    ? 'Direct Bypass Suspected: Near-zero current draw during active grid voltage.'
                    : 'Meter Tampering'),
                feature_importance: undefined,
              }
            : aiResult;

      if (effectiveAiResult) {
        const mappedRiskLevel = mapAiRiskLevel(effectiveAiResult.risk_level);
        const isAnomaly =
          mappedRiskLevel === RiskLevel.HIGH ||
          mappedRiskLevel === RiskLevel.CRITICAL ||
          ['Meter Tampering', 'Electricity Theft'].includes(effectiveAiResult.explanation) ||
          hasBridgeAnomaly;
        const probabilityRaw = Number(effectiveAiResult.probability ?? effectiveAiResult.confidence ?? 0);

        // Save theft prediction to DB
        await prisma.theftPrediction.create({
          data: {
            meterId: meter.id,
            probability: Number.isFinite(probabilityRaw) ? probabilityRaw : 0,
            riskLevel: mappedRiskLevel,
            modelVersion: 'v1.0',
            features: effectiveAiResult.feature_importance,
            verified: false
          }
        });

        if (isAnomaly) {
          await prisma.meterReading.update({
            where: { id: reading.id },
            data: { isAnomaly: true }
          });

          const alertSeverity =
            mappedRiskLevel === RiskLevel.CRITICAL || effectiveAiResult.risk_level === 'High Risk'
              ? AlertSeverity.CRITICAL
              : AlertSeverity.HIGH;
          const alertTitle =
            effectiveAiResult.risk_level === 'High Risk' ? 'Critical Consumption Anomaly' : 'Suspicious Load Pattern';
          const alertDesc = `Meter ${payload.serialNumber} shows ${effectiveAiResult.risk_level} risk. ${effectiveAiResult.explanation || ''} Confidence: ${((effectiveAiResult.confidence || 0.9) * 100).toFixed(1)}%`;

          const savedAlert = await prisma.alert.create({
            data: {
              meterId: meter.id,
              type: AlertType.THEFT_DETECTED,
              severity: alertSeverity,
              status: AlertStatus.NEW,
              title: alertTitle,
              description: alertDesc,
            }
          });

          // Automatically promote high-risk theft alerts into an OPEN incident for Admin Kanban triage
          try {
            const creatorId =
              meter.consumer?.userId ||
              (
                await prisma.user?.findFirst?.({
                  where: {
                    roles: { some: { name: { in: ['ADMIN', 'SUPER_ADMIN', 'UTILITY_OFFICER'] } } },
                  },
                  select: { id: true },
                })
              )?.id ||
              (await prisma.user?.findFirst?.({ select: { id: true } }))?.id;

            if (creatorId && prisma.incident?.create) {
              const savedIncident = await prisma.incident.create({
                data: {
                  title: `${alertTitle} (${payload.serialNumber})`,
                  description: alertDesc,
                  priority:
                    alertSeverity === AlertSeverity.CRITICAL
                      ? IncidentPriority.CRITICAL
                      : IncidentPriority.HIGH,
                  status: IncidentStatus.OPEN,
                  alertId: savedAlert.id,
                  creatorId,
                },
                include: {
                  assignee: { select: { id: true, firstName: true, lastName: true } },
                  creator: { select: { id: true, firstName: true, lastName: true } },
                  alert: true,
                },
              });

              socketService.emitToRole('ADMIN', 'new_incident', savedIncident);
              socketService.emitToRole('UTILITY_OFFICER', 'new_incident', savedIncident);
            }
          } catch (incidentErr: any) {
            logger.warn(`[ReadingProcessor] Auto-incident creation skipped: ${incidentErr?.message || incidentErr}`);
          }

          // Emit alert
          getIO().of('/alerts').emit('alert:new', {
            id: savedAlert.id,
            title: alertTitle,
            description: alertDesc,
            severity: alertSeverity,
            status: savedAlert.status,
            meterId: meter.id,
            serialNumber: payload.serialNumber,
            consumerId: meter.consumerId,
            createdAt: savedAlert.createdAt,
          });

          if (meter.consumerId) {
            getIO().of('/consumer').to(`consumer:${meter.consumerId}`).emit('alert:new', {
              id: savedAlert.id,
              title: alertTitle,
              description: alertDesc,
              severity: alertSeverity,
              createdAt: savedAlert.createdAt,
            });
          }

          if (meter.consumer?.userId) {
            pushService.sendToUser(meter.consumer.userId, alertTitle, alertDesc, {
              type: 'THEFT_DETECTED',
              alertId: savedAlert.id,
              meterId: meter.id,
            }).catch(() => {});
          }
        }
      }

      const broadcastData = {
        ...reading,
        serialNumber: payload.serialNumber,
        consumerId: meter.consumerId,
        latitude: meter.latitude,
        longitude: meter.longitude,
      };

      // Broadcast to /readings namespace for global charts
      getIO().of('/readings').emit('meter:new-reading', broadcastData);

      // Broadcast to /consumer namespace for specific consumer UI
      getIO().of('/consumer').to(`consumer:${meter.consumerId}`).emit('meter:new-reading', broadcastData);
      
      // Update specific dashboard
      getIO().of('/dashboard').emit('dashboard:update', { type: 'reading', data: broadcastData });

    } catch (error: any) {
      logger.error(`[ReadingProcessor] Error processing reading: ${error.message}`);
    }
  }
}

export const readingProcessor = new ReadingProcessor();
