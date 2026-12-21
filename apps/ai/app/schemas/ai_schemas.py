from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Dict, Any
import math

class TheftRequest(BaseModel):
    meter_id: str
    voltage: float
    current: float
    power: float
    energy: float = 0.0
    frequency: float = 50.0
    power_factor: float
    timestamp: Optional[str] = None

class TheftResponse(BaseModel):
    meter_id: str
    risk_score: float
    risk_level: str
    confidence: float
    probability: float
    explanation: str
    feature_importance: Dict[str, float]

class BillRequest(BaseModel):
    consumer_id: str
    historical_usage: List[float]
    tariff_rate: float
    avg_temp: float

class BillResponse(BaseModel):
    consumer_id: str
    current_bill: float
    next_month_bill: float
    next_quarter_bill: float
    annual_cost: float


class CyclePredictionRequest(BaseModel):
    consumer_id: str = Field(..., min_length=1)
    actual_consumed_kwh: float = Field(..., allow_inf_nan=False, ge=0)
    elapsed_days: int = Field(..., ge=0, le=366)
    remaining_days: int = Field(..., ge=0, le=366)
    recent_daily_kwh: Optional[List[float]] = None
    previous_cycle_kwh: Optional[float] = Field(default=None, allow_inf_nan=False, ge=0)
    threshold_units: float = Field(default=500.0, allow_inf_nan=False, ge=0)

    @field_validator("recent_daily_kwh")
    @classmethod
    def validate_recent_daily_kwh(cls, values: Optional[List[float]]) -> Optional[List[float]]:
        if values is None:
            return None
        for val in values:
            if not math.isfinite(val) or val < 0:
                raise ValueError("recent_daily_kwh entries must be finite and non-negative")
        return values


class CyclePredictionResponse(BaseModel):
    consumer_id: str
    actual_consumed_kwh: float
    daily_average_kwh: float
    projected_daily_kwh: float
    predicted_remaining_kwh: float
    predicted_total_kwh: float
    remaining_days: int
    threshold_units: float
    likely_to_exceed_threshold: bool
    units_to_threshold: float
    model_used: str
    uncertainty_range_kwh: Optional[Dict[str, float]] = None
    evaluation_metrics: Dict[str, Any]

class ForecastRequest(BaseModel):
    area_id: str
    historical_demand: List[float]

class ForecastResponse(BaseModel):
    area_id: str
    tomorrow: float
    next_week: float
    next_month: float
    peak_demand: float
    seasonal_trends: str

class ClusterRequest(BaseModel):
    consumer_id: str
    avg_daily_usage: float
    peak_ratio: float
    night_ratio: float

class ClusterResponse(BaseModel):
    consumer_id: str
    cluster_name: str
    confidence: float

class RecommendationResponse(BaseModel):
    consumer_id: str
    recommendations: List[Dict[str, Any]]
