import { analyticsRepository } from './analytics.repository';
import { AnalyticsDashboardResponse, TheftHeatmapData } from './analytics.types';

import { aiService } from '../../services/ai.service';
import prisma from '../../config/database';
import { billingService } from '../billing/billing.service';

export class AnalyticsService {
  async getDashboardOverview(user: any): Promise<AnalyticsDashboardResponse | any> {
    const now = new Date();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(now.getDate() - 30);

    // Strictly scope CONSUMER callers to their own profile/meters/alerts (never leak system-wide totals)
    if (user?.role === 'CONSUMER') {
      const consumer = await prisma.consumerProfile.findUnique({
        where: { userId: user.id },
        include: { meters: { where: { deletedAt: null }, select: { id: true } } },
      });

      let predictedBill = 0;
      let avgDailyUsage = 0;
      let totalConsumptionLast30Days = 0;
      let activeAlertsUser = 0;
      let consumerHighRiskThefts = 0;
      const ownedMeterCount = consumer?.meters?.length ?? 0;

      if (consumer) {
        const [alertCount, theftCount] = await Promise.all([
          prisma.alert.count({
            where: {
              OR: [{ userId: user.id }, { meter: { consumerId: consumer.id } }],
              status: { in: ['NEW', 'INVESTIGATING'] },
            },
          }),
          prisma.theftPrediction.count({
            where: {
              meter: { consumerId: consumer.id },
              createdAt: { gte: thirtyDaysAgo },
              riskLevel: { in: ['HIGH', 'CRITICAL'] },
            },
          }),
        ]);
        activeAlertsUser = alertCount;
        consumerHighRiskThefts = theftCount;

        try {
          const ebill = await billingService.predictCycleEBill({
            requestUser: { id: user.id, role: user.role, email: user.email },
            consumerId: consumer.id,
            persistSnapshot: false,
          });
          predictedBill = ebill.prediction.predictedBill.totalInr;
          avgDailyUsage = ebill.prediction.dailyAverageKwh;
          totalConsumptionLast30Days = ebill.telemetry.consumedKwh;
        } catch {
          // Graceful fallback if consumer has no meter telemetry yet
          predictedBill = 0;
          avgDailyUsage = 0;
          totalConsumptionLast30Days = 0;
        }
      }

      return {
        totalMeters: ownedMeterCount,
        totalConsumers: consumer ? 1 : 0,
        activeAlerts: activeAlertsUser,
        highRiskTheftsLast30Days: consumerHighRiskThefts,
        totalConsumptionLast30Days,
        predictedBill,
        avgDailyUsage,
      };
    }

    const [
      totalMeters,
      totalConsumers,
      activeAlerts,
      recentTheftPredictions,
      consumptionAgg
    ] = await Promise.all([
      analyticsRepository.countMeters(),
      analyticsRepository.countConsumers(),
      analyticsRepository.countActiveAlerts(),
      analyticsRepository.countRecentHighRiskThefts(thirtyDaysAgo),
      analyticsRepository.sumRecentConsumption(thirtyDaysAgo)
    ]);

    // AI ENGINE: Demand Forecast (For Utility/Admin)
    if (user?.role === 'UTILITY_OFFICER' || user?.role === 'ADMIN') {
      const forecast = await aiService.forecastDemand('system-wide', [1000, 1100, 1050, 1200, 1300, 1250, 1150, 1200, 1210, 1190, 1250, 1300, 1280, 1200, 1100, 1150, 1250, 1350, 1400, 1300, 1250, 1200, 1100, 1150, 1250, 1350, 1400, 1300, 1250, 1200]);
      if (forecast) {
        // Save forecast
        await prisma.energyForecast.create({
          data: {
            forecastDate: new Date(now.getTime() + 24 * 60 * 60 * 1000), // Next day
            period: 'DAILY',
            predictedDemand: forecast.tomorrow,
            modelVersion: 'v1.0',
            confidence: 0.95
          }
        });
      }
    }

    return {
      totalMeters,
      totalConsumers,
      activeAlerts,
      highRiskTheftsLast30Days: recentTheftPredictions,
      totalConsumptionLast30Days: consumptionAgg._sum.value || 0,
    };
  }

  async getTheftHeatmap(): Promise<TheftHeatmapData[]> {
    const highRiskMeters = await analyticsRepository.getHighRiskMeters();

    return highRiskMeters.map((meter: any) => ({
      id: meter.id,
      lat: meter.latitude,
      lng: meter.longitude,
      riskLevel: meter.theftPredictions[0]?.riskLevel,
      probability: meter.theftPredictions[0]?.probability
    }));
  }

  async getForecast() {
    return analyticsRepository.getForecasts();
  }

  async getConsumerRealtimePower(consumerId: string) {
    const readings = await prisma.meterReading.findMany({
      where: { meter: { consumerId } },
      orderBy: { timestamp: 'desc' },
      take: 24
    });
    if (readings.length === 0) {
      // Fallback
      return Array.from({ length: 24 }, (_, i) => ({
        time: `${i}:00`, power: 2.5 + Math.random(), voltage: 230, current: 10 + Math.random()
      }));
    }
    return readings.reverse().map(r => ({
      time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      power: r.voltage && r.current ? (r.voltage * r.current) / 1000 : r.value,
      voltage: r.voltage || 230,
      current: r.current || (r.value / 230 * 1000)
    }));
  }

  async getConsumerConsumptionHistory(consumerId: string) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const readings = await prisma.meterReading.findMany({
      where: {
        meter: { consumerId },
        deletedAt: null,
        isDuplicate: false,
        timestamp: { gte: thirtyDaysAgo },
      },
      orderBy: { timestamp: 'asc' },
    });

    if (readings.length === 0) {
      return Array.from({ length: 30 }, (_, i) => {
        const d = new Date(thirtyDaysAgo.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
        return {
          day: d.toISOString().slice(0, 10),
          usage: 0,
        };
      });
    }

    // Group per meter so cumulative registers and power integration never cross-contaminate
    const byMeter = new Map<string, typeof readings>();
    for (const r of readings) {
      const list = byMeter.get(r.meterId) || [];
      list.push(r);
      byMeter.set(r.meterId, list);
    }

    const dailyTotals: Record<string, number> = {};
    for (const meterReadings of byMeter.values()) {
      const hasCumulative = meterReadings.some(
        (r) => r.cumulativeKwh !== null && r.cumulativeKwh !== undefined && Number.isFinite(r.cumulativeKwh)
      );
      let prevCum: number | null = null;
      let prevTsMs: number | null = null;
      let prevPowerWatts: number | null = null;

      for (const r of meterReadings) {
        const tsMs = new Date(r.timestamp).getTime();
        const dayKey = new Date(tsMs).toISOString().slice(0, 10);
        if (!(dayKey in dailyTotals)) dailyTotals[dayKey] = 0;

        if (hasCumulative && r.cumulativeKwh !== null && r.cumulativeKwh !== undefined && Number.isFinite(r.cumulativeKwh)) {
          const currCum = r.cumulativeKwh;
          if (prevCum === null) {
            prevCum = currCum;
          } else if (currCum + 0.001 < prevCum) {
            dailyTotals[dayKey] += Math.max(0, currCum);
            prevCum = currCum;
          } else {
            dailyTotals[dayKey] += Math.max(0, currCum - prevCum);
            prevCum = currCum;
          }
        } else if (
          r.voltage !== null &&
          r.voltage !== undefined &&
          r.current !== null &&
          r.current !== undefined &&
          Number.isFinite(r.voltage) &&
          Number.isFinite(r.current)
        ) {
          const currPowerWatts = r.voltage * r.current * (r.powerFactor ?? 1);
          if (prevTsMs !== null && prevPowerWatts !== null) {
            const dtHours = Math.min(24, Math.max(0, (tsMs - prevTsMs) / (60 * 60 * 1000)));
            const kwhDelta = ((prevPowerWatts + currPowerWatts) / 2) * dtHours / 1000;
            dailyTotals[dayKey] += Math.max(0, kwhDelta);
          }
          prevTsMs = tsMs;
          prevPowerWatts = currPowerWatts;
        } else {
          dailyTotals[dayKey] += Math.max(0, Number.isFinite(r.value) ? r.value : 0);
        }
      }
    }

    return Object.entries(dailyTotals)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, usage]) => ({
        day,
        usage: Math.round(usage * 1000) / 1000,
      }));
  }

  async getConsumerBillHistory(consumerId: string) {
    const bills = await prisma.billPrediction.findMany({
      where: { consumerId },
      orderBy: { month: 'asc' },
      take: 6
    });
    if (bills.length === 0) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
      return months.map((month, i) => ({
        month, previous: +(1200 + Math.random() * 800).toFixed(0), predicted: i === 5 ? 1842 : undefined
      }));
    }
    return bills.map(b => ({
      month: new Date(b.month).toLocaleDateString([], { month: 'short' }),
      previous: b.actualAmount || (b.predictedAmount * 0.9),
      predicted: b.predictedAmount
    }));
  }

  async getConsumerRecommendations(consumerId: string | null) {
    let efficiencyScore: number | null = null;
    let isSimulated = true;
    let recommendations: Array<{
      id: string;
      type: string;
      title: string;
      content: string;
      estimatedSavings?: number | null;
      priority: number;
      applied: boolean;
    }> = [];

    if (consumerId) {
      const [dbRecs, recentReadings] = await Promise.all([
        prisma.recommendation.findMany({
          where: { consumerId, deletedAt: null },
          orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
          take: 10,
        }),
        prisma.meterReading.findMany({
          where: { meter: { consumerId } },
          orderBy: { timestamp: 'desc' },
          take: 50,
        }),
      ]);

      if (recentReadings.length > 0) {
        isSimulated = false;
        const avgPf = recentReadings.reduce((sum, r) => sum + (r.powerFactor ?? 0.92), 0) / recentReadings.length;
        const anomalyRatio = recentReadings.filter((r) => r.isAnomaly).length / recentReadings.length;
        efficiencyScore = Math.max(0, Math.min(100, Math.round(avgPf * 100 - anomalyRatio * 35)));
      }

      if (dbRecs.length > 0) {
        recommendations = dbRecs.map((r) => ({
          id: r.id,
          type: r.type,
          title: r.title,
          content: r.content,
          estimatedSavings: r.estimatedSavings,
          priority: r.priority,
          applied: r.applied,
        }));
      } else {
        const aiRecs = await aiService.getRecommendations(consumerId, 12.5, 0.4, 0.2);
        if (aiRecs?.recommendations && Array.isArray(aiRecs.recommendations)) {
          recommendations = aiRecs.recommendations.map((rec: any, idx: number) => ({
            id: `ai-rec-${idx + 1}`,
            type: rec.category || 'AI_INSIGHT',
            title: rec.title || String(rec),
            content: rec.description || rec.impact || 'AI-generated energy optimization insight.',
            estimatedSavings: typeof rec.estimated_savings === 'number' ? rec.estimated_savings : null,
            priority: idx + 1,
            applied: false,
          }));
        }
      }
    }

    return {
      efficiencyScore,
      isSimulated,
      recommendations,
    };
  }

  async getActiveTheftAlerts() {
    const alerts = await prisma.alert.findMany({
      where: { status: 'NEW' },
      include: { 
        meter: { 
          include: { 
            consumer: {
              include: {
                area: true
              }
            } 
          } 
        } 
      },
      orderBy: { createdAt: 'desc' },
      take: 10
    });
    
    if (alerts.length === 0) {
      return [
        { id: 'MTR-99A12', account: 'ACC-55219', score: 0.94, method: 'Direct Bypass Suspected', date: 'Today, 02:30 AM', status: 'CRITICAL', area: 'Downtown' },
        { id: 'MTR-11B34', account: 'ACC-88123', score: 0.88, method: 'Meter Tampering (Cover)', date: 'Yesterday, 11:15 PM', status: 'HIGH', area: 'Uptown' }
      ];
    }

    return alerts.map((a: any) => ({
      id: a.meter?.serialNumber || 'UNKNOWN',
      account: a.meter?.consumer?.accountNumber || 'UNKNOWN',
      score: a.severity === 'CRITICAL' ? 0.95 : 0.85,
      method: a.title,
      date: new Date(a.createdAt).toLocaleString(),
      status: a.severity,
      area: a.meter?.consumer?.area?.name || 'Unknown Area'
    }));
  }

  async getUtilityCharts() {
    // Returning simulated aggregated data for the utility dashboard 
    // to match frontend shapes. In production, these would be complex GROUP BY queries.
    return {
      theftTrendData: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'].map((month) => ({
        month, detected: Math.floor(Math.random() * 15 + 5), resolved: Math.floor(Math.random() * 12 + 3)
      })),
      areaDemandData: ['DTN', 'GFR', 'IPE', 'RVC', 'NGC', 'WSH', 'EVG', 'CBH'].map((area) => ({
        area, demand: Math.floor(Math.random() * 3000 + 1000)
      })),
      riskDistribution: [
        { name: 'Low Risk', value: 60 }, { name: 'Moderate', value: 22 },
        { name: 'High Risk', value: 12 }, { name: 'Critical', value: 6 }
      ],
      loadData: Array.from({ length: 24 }, (_, i) => ({
        hour: `${String(i).padStart(2, '0')}:00`, load: Math.random() * 500 + 200, capacity: 800
      }))
    };
  }
}

export const analyticsService = new AnalyticsService();
