import axios from 'axios';
import config from '../config';
import logger from '../config/logger';

function resolveAiBaseUrl(): string | null {
  const explicit = (process.env.AI_ENGINE_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const configured = (config.ai.serviceUrl || '').trim();
  if (!configured) return null;
  return `${configured.replace(/\/+$/, '')}/api/ai`;
}

export class AIService {
  async predictTheft(meterId: string, voltage: number, current: number, powerFactor: number, frequency: number, value: number) {
    const aiUrl = resolveAiBaseUrl();
    if (!aiUrl) return null;
    try {
      const response = await axios.post(`${aiUrl}/theft`, {
        meter_id: meterId,
        voltage,
        current,
        power: voltage * current, // basic calc
        energy: value,
        frequency,
        power_factor: powerFactor,
        timestamp: new Date().toISOString()
      }, { timeout: 5000 });
      return response.data;
    } catch (error: any) {
      logger.error(`AI Engine Theft Predict Error: ${error.message}`);
      return null;
    }
  }

  async predictCycleConsumption(payload: {
    consumer_id: string;
    actual_consumed_kwh: number;
    elapsed_days: number;
    remaining_days: number;
    recent_daily_kwh?: number[];
    previous_cycle_kwh?: number | null;
    threshold_units?: number;
  }) {
    const aiUrl = resolveAiBaseUrl();
    if (!aiUrl) return null;
    try {
      const response = await axios.post(`${aiUrl}/predict-cycle`, payload, { timeout: 5000 });
      return response.data;
    } catch (error: any) {
      logger.warn(`AI Engine Cycle Predict unavailable (${error.message}); using deterministic fallback`);
      return null;
    }
  }

  async predictBill(consumerId: string, historicalUsage: number[], tariffRate: number, avgTemp: number) {
    const aiUrl = resolveAiBaseUrl();
    if (!aiUrl) return null;
    try {
      const response = await axios.post(`${aiUrl}/bill`, {
        consumer_id: consumerId,
        historical_usage: historicalUsage,
        tariff_rate: tariffRate,
        avg_temp: avgTemp
      }, { timeout: 5000 });
      return response.data;
    } catch (error: any) {
      logger.error(`AI Engine Bill Predict Error: ${error.message}`);
      return null;
    }
  }

  async forecastDemand(areaId: string, historicalDemand: number[]) {
    const aiUrl = resolveAiBaseUrl();
    if (!aiUrl) return null;
    try {
      const response = await axios.post(`${aiUrl}/forecast`, {
        area_id: areaId,
        historical_demand: historicalDemand
      }, { timeout: 5000 });
      return response.data;
    } catch (error: any) {
      logger.error(`AI Engine Forecast Error: ${error.message}`);
      return null;
    }
  }

  async getConsumerCluster(consumerId: string, avgDailyUsage: number, peakRatio: number, nightRatio: number) {
    const aiUrl = resolveAiBaseUrl();
    if (!aiUrl) return null;
    try {
      const response = await axios.post(`${aiUrl}/cluster`, {
        consumer_id: consumerId,
        avg_daily_usage: avgDailyUsage,
        peak_ratio: peakRatio,
        night_ratio: nightRatio
      }, { timeout: 5000 });
      return response.data;
    } catch (error: any) {
      logger.error(`AI Engine Clustering Error: ${error.message}`);
      return null;
    }
  }

  async getRecommendations(consumerId: string, avgDailyUsage: number, peakRatio: number, nightRatio: number) {
    const aiUrl = resolveAiBaseUrl();
    if (!aiUrl) return null;
    try {
      const response = await axios.get(
        `${aiUrl}/recommendations/${encodeURIComponent(consumerId)}`,
        {
          params: {
            avg_daily_usage: avgDailyUsage,
            peak_ratio: peakRatio,
            night_ratio: nightRatio,
          },
          timeout: 5000,
        }
      );
      return response.data;
    } catch (error: any) {
      logger.error(`AI Engine Recommendation Error: ${error.message}`);
      return null;
    }
  }
}

export const aiService = new AIService();
