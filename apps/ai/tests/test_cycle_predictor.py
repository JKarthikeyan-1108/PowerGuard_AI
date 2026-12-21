from fastapi.testclient import TestClient
import pytest

from app.main import app
from app.routes import ai as ai_routes
from app.services.cycle_predictor import CyclePredictorService

client = TestClient(app)


def test_predict_cycle_threshold_alert_and_no_unvalidated_uncertainty():
    resp = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-01",
            "actual_consumed_kwh": 320.0,
            "elapsed_days": 30,
            "remaining_days": 30,
            "recent_daily_kwh": [10.2, 11.1, 10.8, 12.0, 11.5],
            "previous_cycle_kwh": 480.0,
            "threshold_units": 500.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["consumer_id"] == "cons-tn-01"
    assert data["actual_consumed_kwh"] == 320.0
    assert data["predicted_remaining_kwh"] > 0
    assert data["predicted_total_kwh"] > 500.0
    assert data["likely_to_exceed_threshold"] is True
    assert data["units_to_threshold"] == 180.0
    # Fewer than 14 daily observations => uncertainty band must remain null/unsupported
    assert data["uncertainty_range_kwh"] is None
    assert data["evaluation_metrics"]["uncertainty_range_supported"] is False


def test_predict_cycle_with_sufficient_daily_history_emits_walk_forward_metrics():
    daily_series = [7.8, 8.1, 7.9, 8.2, 8.0, 8.4, 7.7, 8.3, 8.5, 8.1, 7.9, 8.2, 8.4, 8.6, 8.0, 8.3]
    resp = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-02",
            "actual_consumed_kwh": 260.0,
            "elapsed_days": 32,
            "remaining_days": 28,
            "recent_daily_kwh": daily_series,
            "threshold_units": 500.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["predicted_total_kwh"] < 500.0
    assert data["likely_to_exceed_threshold"] is False
    assert data["evaluation_metrics"]["uncertainty_range_supported"] is True
    assert data["evaluation_metrics"]["walk_forward_mae_kwh"] is not None
    assert data["evaluation_metrics"]["walk_forward_rmse_kwh"] is not None
    assert data["uncertainty_range_kwh"] is not None
    assert data["uncertainty_range_kwh"]["low_kwh"] <= data["predicted_total_kwh"]
    assert data["uncertainty_range_kwh"]["high_kwh"] >= data["predicted_total_kwh"]


def test_predict_cycle_elapsed_days_zero_and_negative_rejection():
    resp_zero = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-03",
            "actual_consumed_kwh": 10.0,
            "elapsed_days": 0,
            "remaining_days": 59,
            "threshold_units": 500.0,
        },
    )
    assert resp_zero.status_code == 200
    assert resp_zero.json()["daily_average_kwh"] == 10.0

    resp_neg = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-03",
            "actual_consumed_kwh": 10.0,
            "elapsed_days": -1,
            "remaining_days": 59,
            "threshold_units": 500.0,
        },
    )
    assert resp_neg.status_code == 422


def test_predict_cycle_remaining_days_zero_with_14_plus_days_withholds_uncertainty():
    daily_series = [8.0] * 15
    resp = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-04",
            "actual_consumed_kwh": 480.0,
            "elapsed_days": 60,
            "remaining_days": 0,
            "recent_daily_kwh": daily_series,
            "threshold_units": 500.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["predicted_remaining_kwh"] == 0.0
    assert data["predicted_total_kwh"] == 480.0
    assert data["uncertainty_range_kwh"] is None
    assert data["evaluation_metrics"]["uncertainty_range_supported"] is False
    assert data["evaluation_metrics"]["walk_forward_mae_kwh"] is not None


def test_predict_cycle_early_cycle_previous_cycle_regularization():
    resp = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-05",
            "actual_consumed_kwh": 16.0,
            "elapsed_days": 2,
            "remaining_days": 58,
            "previous_cycle_kwh": 600.0,
            "threshold_units": 500.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    # observed_daily_avg=8.0, prev_daily=600/60=10.0 => blended projected_daily=9.0
    assert data["daily_average_kwh"] == 8.0
    assert data["projected_daily_kwh"] == 9.0
    assert data["predicted_total_kwh"] == 538.0
    assert data["likely_to_exceed_threshold"] is True


def test_predict_cycle_exact_500_cliff_boundary_and_already_exceeded():
    resp_exact = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-06",
            "actual_consumed_kwh": 300.0,
            "elapsed_days": 30,
            "remaining_days": 20,
            "threshold_units": 500.0,
        },
    )
    assert resp_exact.status_code == 200
    exact_data = resp_exact.json()
    assert exact_data["predicted_total_kwh"] == 500.0
    assert exact_data["likely_to_exceed_threshold"] is False
    assert exact_data["units_to_threshold"] == 200.0

    resp_over = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-tn-07",
            "actual_consumed_kwh": 540.0,
            "elapsed_days": 45,
            "remaining_days": 15,
            "threshold_units": 500.0,
        },
    )
    assert resp_over.status_code == 200
    over_data = resp_over.json()
    assert over_data["likely_to_exceed_threshold"] is True
    assert over_data["units_to_threshold"] == 0.0


@pytest.mark.parametrize(
    "raw_body",
    [
        '{"consumer_id":"c1","actual_consumed_kwh":NaN,"elapsed_days":10,"remaining_days":50}',
        '{"consumer_id":"c1","actual_consumed_kwh":Infinity,"elapsed_days":10,"remaining_days":50}',
        '{"consumer_id":"c1","actual_consumed_kwh":-5.0,"elapsed_days":10,"remaining_days":50}',
        '{"consumer_id":"c1","actual_consumed_kwh":100.0,"elapsed_days":10,"remaining_days":50,"threshold_units":-1.0}',
        '{"consumer_id":"c1","actual_consumed_kwh":100.0,"elapsed_days":10,"remaining_days":50,"previous_cycle_kwh":Infinity}',
        '{"consumer_id":"c1","actual_consumed_kwh":100.0,"elapsed_days":10,"remaining_days":50,"recent_daily_kwh":[5.0,NaN]}',
        '{"consumer_id":"c1","actual_consumed_kwh":100.0,"elapsed_days":10,"remaining_days":50,"recent_daily_kwh":[5.0,-1.0]}',
    ],
)
def test_predict_cycle_rejects_non_finite_and_negative_inputs_with_422(raw_body):
    resp = client.post(
        "/api/ai/predict-cycle",
        content=raw_body,
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 422


def test_cycle_predictor_service_rejects_non_finite_directly():
    svc = CyclePredictorService()
    with pytest.raises(ValueError):
        svc.predict("c1", float("inf"), 10, 50)
    with pytest.raises(ValueError):
        svc.predict("c1", 10.0, 10, 50, threshold_units=float("nan"))
    with pytest.raises(ValueError):
        svc.predict("c1", 10.0, 10, 50, recent_daily_kwh=[1.0, float("nan")])


def test_prediction_history_is_bounded_to_500_and_history_endpoint_slices_safely():
    ai_routes.prediction_history.clear()
    payload = {
        "consumer_id": "cons-hist",
        "actual_consumed_kwh": 100.0,
        "elapsed_days": 10,
        "remaining_days": 50,
    }
    for _ in range(510):
        resp = client.post("/api/ai/predict-cycle", json=payload)
        assert resp.status_code == 200

    assert len(ai_routes.prediction_history) == 500
    hist_resp = client.get("/api/ai/history")
    assert hist_resp.status_code == 200
    assert len(hist_resp.json()["history"]) == 50


def test_predict_cycle_returns_503_when_unavailable_and_sanitizes_500(monkeypatch):
    monkeypatch.setattr(ai_routes, "cycle_predictor", None)
    resp_503 = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-503",
            "actual_consumed_kwh": 100.0,
            "elapsed_days": 10,
            "remaining_days": 50,
        },
    )
    assert resp_503.status_code == 503

    class BrokenPredictor:
        def predict(self, **kwargs):
            raise RuntimeError("sensitive_internal_db_dsn_secret")

    monkeypatch.setattr(ai_routes, "cycle_predictor", BrokenPredictor())
    resp_500 = client.post(
        "/api/ai/predict-cycle",
        json={
            "consumer_id": "cons-500",
            "actual_consumed_kwh": 100.0,
            "elapsed_days": 10,
            "remaining_days": 50,
        },
    )
    assert resp_500.status_code == 500
    assert "sensitive_internal_db_dsn_secret" not in resp_500.json()["detail"]
    assert resp_500.json()["detail"] == "Cycle prediction failed."
