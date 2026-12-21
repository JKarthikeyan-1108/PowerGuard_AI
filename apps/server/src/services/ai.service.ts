import axios from 'axios';
import config from '../config';
import logger from '../config/logger';

const AI_URL = process.env.AI_ENGINE_URL || `${config.ai.serviceUrl}/api/ai`;

export class AIService {
  async predictTheft(meterId: string, voltage: number, current: number, powerFactor: number, frequency: number, value: number) {
    try {
      const response = await axios.post(`${AI_URL}/theft`, {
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
    try {
      const response = await axios.post(`${AI_URL}/predict-cycle`, payload, { timeout: 5000 });
      return response.data;
    } catch (error: any) {
      logger.warn(`AI Engine Cycle Predict unavailable (${error.message}); using deterministic fallback`);
      return null;
    }
  }

  async predictBill(consumerId: string, historicalUsage: number[], tariffRate: number, avgTemp: number) {
    try {
      const response = await axios.post(`${AI_URL}/bill`, {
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
    try {
      const response = await axios.post(`${AI_URL}/forecast`, {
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
    try {
      const response = await axios.post(`${AI_URL}/cluster`, {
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
    try {
      const response = await axios.get(
        `${AI_URL}/recommendations/${encodeURIComponent(consumerId)}`,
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
