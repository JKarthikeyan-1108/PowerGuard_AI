from typing import List, Optional, Dict, Any
import math


class CyclePredictorService:
    """
    Forecasts remaining and total bi-monthly kWh consumption for domestic TNPDCL cycles.
    Returns energy units only; monetary tariff computation is delegated to the deterministic
    integer-paise tariff engine on the Express backend.
    Uncertainty intervals are emitted ONLY when empirical rolling walk-forward error is
    computable from >= 14 daily observations.
    """

    MODEL_VERSION = "TrendWeightedBiMonthlyForecaster-v1.0"

    def predict(
        self,
        consumer_id: str,
        actual_consumed_kwh: float,
        elapsed_days: int,
        remaining_days: int,
        recent_daily_kwh: Optional[List[float]] = None,
        previous_cycle_kwh: Optional[float] = None,
        threshold_units: float = 500.0,
    ) -> Dict[str, Any]:
        if not math.isfinite(actual_consumed_kwh):
            raise ValueError("actual_consumed_kwh must be finite")
        if not math.isfinite(threshold_units) or threshold_units < 0:
            raise ValueError("threshold_units must be finite and non-negative")
        if previous_cycle_kwh is not None and (not math.isfinite(previous_cycle_kwh) or previous_cycle_kwh < 0):
            raise ValueError("previous_cycle_kwh must be finite and non-negative")

        safe_actual = max(0.0, float(actual_consumed_kwh))
        safe_elapsed = max(1, int(elapsed_days))
        safe_remaining = max(0, int(remaining_days))
        safe_threshold = max(0.0, float(threshold_units))
        clean_daily: List[float] = []
        for x in (recent_daily_kwh or []):
            if x is None:
                continue
            val = float(x)
            if not math.isfinite(val) or val < 0:
                raise ValueError("recent_daily_kwh entries must be finite and non-negative")
            clean_daily.append(val)

        observed_daily_avg = round(safe_actual / safe_elapsed, 3)

        # Compute EWMA (alpha=0.35) over recent daily kWh readings when available
        if len(clean_daily) > 0:
            ewma = clean_daily[0]
            alpha = 0.35
            for val in clean_daily[1:]:
                ewma = alpha * val + (1.0 - alpha) * ewma
            # Blend recent EWMA (60%) with cycle average pace (40%)
            projected_daily = 0.6 * ewma + 0.4 * observed_daily_avg
        elif previous_cycle_kwh is not None and previous_cycle_kwh > 0 and safe_elapsed <= 3:
            # Very early in cycle with minimal history: lightly regularize with previous cycle daily rate
            prev_daily = previous_cycle_kwh / max(safe_elapsed + safe_remaining, 60)
            projected_daily = 0.5 * observed_daily_avg + 0.5 * prev_daily
        else:
            projected_daily = observed_daily_avg

        projected_daily = round(max(0.0, projected_daily), 3)
        predicted_remaining_kwh = round(projected_daily * safe_remaining, 3)
        predicted_total_kwh = round(safe_actual + predicted_remaining_kwh, 3)

        # Honest walk-forward error evaluation on recent daily telemetry (no fabricated accuracy)
        eval_metrics: Dict[str, Any] = {
            "observed_daily_points": len(clean_daily),
            "walk_forward_mae_kwh": None,
            "walk_forward_rmse_kwh": None,
            "uncertainty_range_supported": False,
            "validation_note": (
                "Field-validated multi-cycle TNPDCL dataset not yet benchmarked; "
                "uncertainty range omitted until >= 14 daily observations are available."
            ),
        }
        uncertainty_range_kwh: Optional[Dict[str, float]] = None

        if len(clean_daily) >= 7:
            # 1-step-ahead walk-forward residuals using EWMA alpha=0.35 starting after index 2
            abs_errs: List[float] = []
            sq_errs: List[float] = []
            pred = sum(clean_daily[:3]) / 3.0
            alpha = 0.35
            for actual_day in clean_daily[3:]:
                err = actual_day - pred
                abs_errs.append(abs(err))
                sq_errs.append(err * err)
                pred = alpha * actual_day + (1.0 - alpha) * pred

            mae = round(sum(abs_errs) / len(abs_errs), 4)
            rmse = round(math.sqrt(sum(sq_errs) / len(sq_errs)), 4)
            eval_metrics["walk_forward_mae_kwh"] = mae
            eval_metrics["walk_forward_rmse_kwh"] = rmse

            if len(clean_daily) >= 14 and safe_remaining > 0:
                margin = round(1.96 * rmse * math.sqrt(safe_remaining), 3)
                eval_metrics["uncertainty_range_supported"] = True
                eval_metrics["validation_note"] = (
                    f"1-step rolling walk-forward backtest on {len(abs_errs)} observed days "
                    f"(MAE={mae} kWh/day, RMSE={rmse} kWh/day)."
                )
                uncertainty_range_kwh = {
                    "low_kwh": round(max(safe_actual, predicted_total_kwh - margin), 3),
                    "high_kwh": round(predicted_total_kwh + margin, 3),
                    "half_width_kwh": margin,
                    "confidence_level": 0.95,
                }
            else:
                eval_metrics["validation_note"] = (
                    f"Rolling walk-forward on {len(abs_errs)} days (MAE={mae}, RMSE={rmse}); "
                    "uncertainty band withheld until >= 14 daily observations and >0 remaining days."
                )

        return {
            "consumer_id": consumer_id,
            "actual_consumed_kwh": safe_actual,
            "daily_average_kwh": observed_daily_avg,
            "projected_daily_kwh": projected_daily,
            "predicted_remaining_kwh": predicted_remaining_kwh,
            "predicted_total_kwh": predicted_total_kwh,
            "remaining_days": safe_remaining,
            "threshold_units": safe_threshold,
            "likely_to_exceed_threshold": predicted_total_kwh > safe_threshold,
            "units_to_threshold": round(max(0.0, safe_threshold - safe_actual), 3),
            "model_used": self.MODEL_VERSION,
            "uncertainty_range_kwh": uncertainty_range_kwh,
            "evaluation_metrics": eval_metrics,
        }
