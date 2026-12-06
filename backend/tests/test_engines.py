from __future__ import annotations

import sys
import time
from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, engine
from app.main import app
from app.services.digital_twin import run_digital_twin_simulation
from app.services.ml_predictor import train_models
from app.services.process_mining import compute_overview, discover_process_map

SAMPLE_CSV = BACKEND_DIR.parent / "data" / "sample_procurement_p2p.csv"


def _load_sample_df() -> pd.DataFrame:
    df = pd.read_csv(SAMPLE_CSV)
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    return df


def test_process_mining_bottleneck_and_rework():
    df = _load_sample_df()
    overview = compute_overview(df)
    assert overview["total_cases"] == 1500
    assert 18.0 <= overview["rework_rate_pct"] <= 26.0

    pm = discover_process_map(df)
    top_bottleneck = pm["bottlenecks"][0]["activity"]
    assert top_bottleneck == "Manager Approval", f"Expected Manager Approval, got {top_bottleneck}"
    assert len(pm["rework_loops"]) >= 2


def test_ml_predictor_accuracy_and_speed():
    df = _load_sample_df()
    t0 = time.perf_counter()
    metrics = train_models(dataset_id=999, df=df)
    elapsed = time.perf_counter() - t0
    assert elapsed < 20.0
    assert metrics["roc_auc"] > 0.75, f"Expected ROC-AUC > 0.75, got {metrics['roc_auc']}"
    assert len(metrics["feature_importances"]) > 0


def test_digital_twin_calibration_and_whatif_delta():
    df = _load_sample_df()
    res = run_digital_twin_simulation(
        df,
        scenario={
            "scenario_name": "Auto-Approve < 5000",
            "auto_approve_threshold": 5000,
            "num_cases": 300,
        },
    )
    assert res["calibration"]["calibration_accuracy_pct"] >= 85.0
    assert res["simulated"]["avg_cycle_hrs"] < res["baseline"]["avg_cycle_hrs"]
    assert (
        res["simulated"]["wait_by_activity"]["Manager Approval"]
        < res["baseline"]["wait_by_activity"]["Manager Approval"]
    )


def test_end_to_end_api_smoke():
    Base.metadata.create_all(bind=engine)
    client = TestClient(app)

    r_load = client.post("/api/datasets/load-sample")
    assert r_load.status_code == 200
    ds_id = r_load.json()["id"]

    assert client.get(f"/api/datasets/{ds_id}/overview").status_code == 200
    assert client.get(f"/api/datasets/{ds_id}/process-map").status_code == 200
    assert client.get(f"/api/datasets/{ds_id}/variants").status_code == 200
    assert client.post(f"/api/datasets/{ds_id}/ml/train").status_code == 200
    assert client.get(f"/api/datasets/{ds_id}/ml/predictions").status_code == 200

    r_sim = client.post(
        f"/api/datasets/{ds_id}/simulate",
        json={"scenario_name": "Smoke Auto-Approve", "auto_approve_threshold": 5000, "num_cases": 200},
    )
    assert r_sim.status_code == 200
    sim_id = r_sim.json()["simulation_run_id"]

    r_adv = client.post(
        f"/api/datasets/{ds_id}/advisor/generate",
        json={"simulation_run_id": sim_id},
    )
    assert r_adv.status_code == 200
    body = r_adv.json()
    assert "executive_summary" in body and len(body["recommendations"]) >= 3

    r_dag = client.post(f"/api/datasets/{ds_id}/pipeline/run")
    assert r_dag.status_code == 200
    dag_body = r_dag.json()
    assert dag_body["execution_order"][0] == "bronze_ingest"
    assert dag_body["execution_order"][1] == "silver_clean_events"
    assert dag_body["execution_order"][-1] == "gold_executive_brief"
    assert all(t["status"] == "success" for t in dag_body["tasks"])

    r_inv = client.get(f"/api/datasets/{ds_id}/pipeline/status")
    assert r_inv.status_code == 200
    layers = r_inv.json()["layers"]
    assert len(layers["bronze"]) >= 1
    assert len(layers["silver"]) >= 1
    assert len(layers["gold"]) >= 4
