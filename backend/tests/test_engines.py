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
from app.services.ingestion import parse_xes_bytes
from app.services.ml_predictor import get_model_diagnostics, train_models
from app.services.process_mining import (
    compute_conformance_and_suppliers,
    compute_overview,
    discover_process_map,
)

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
    assert elapsed < 30.0
    assert metrics["roc_auc"] > 0.75, f"Expected ROC-AUC > 0.75, got {metrics['roc_auc']}"
    assert len(metrics["feature_importances"]) > 0
    assert metrics["cv_stability"]["folds"] == 5
    assert metrics["cv_stability"]["roc_auc_mean"] > 0.75
    assert len(metrics["supplier_breakdown"]) >= 4

    diag = get_model_diagnostics(dataset_id=999, df=df)
    assert diag["drift"]["status"] == "stable"
    assert diag["drift"]["retrain_recommended"] is False


def test_xes_ingestion_parser():
    xes_xml = b"""<?xml version="1.0" encoding="UTF-8" ?>
    <log xes.version="2.0" xmlns="http://www.xes-standard.org/">
      <trace>
        <string key="concept:name" value="PO_XES_001"/>
        <float key="po_amount" value="12500.0"/>
        <string key="supplier" value="Supplier_D"/>
        <event>
          <string key="concept:name" value="Create Purchase Request"/>
          <date key="time:timestamp" value="2026-01-10T09:00:00Z"/>
          <string key="org:resource" value="Buyer_01"/>
          <float key="cost:total" value="55.0"/>
        </event>
        <event>
          <string key="concept:name" value="Payment Executed"/>
          <date key="time:timestamp" value="2026-01-14T15:30:00Z"/>
          <string key="org:resource" value="Finance_01"/>
          <float key="cost:total" value="40.0"/>
        </event>
      </trace>
    </log>"""
    df = parse_xes_bytes(xes_xml)
    assert len(df) == 2
    assert df["case_id"].iloc[0] == "PO_XES_001"
    assert df["supplier"].iloc[0] == "Supplier_D"
    assert list(df["activity"]) == ["Create Purchase Request", "Payment Executed"]


def test_conformance_and_supplier_latency():
    df = _load_sample_df()
    conf = compute_conformance_and_suppliers(df)
    assert 0.0 < conf["overall_fitness_pct"] <= 100.0
    assert conf["conformant_cases"] + conf["non_conformant_cases"] == 1500
    assert len(conf["violation_breakdown"]) >= 2
    top_two_suppliers = {s["supplier"] for s in conf["supplier_latency"][:2]}
    assert top_two_suppliers == {"Supplier_D", "Supplier_F"}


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
    mc = res["monte_carlo"]
    assert mc["replications"] == 5
    assert mc["cycle_time_min_hrs"] <= mc["cycle_time_median_hrs"] <= mc["cycle_time_max_hrs"]


def test_end_to_end_api_smoke():
    Base.metadata.create_all(bind=engine)
    client = TestClient(app)

    r_load = client.post("/api/datasets/load-sample")
    assert r_load.status_code == 200
    ds_id = r_load.json()["id"]

    assert client.get(f"/api/datasets/{ds_id}/overview").status_code == 200
    assert client.get(f"/api/datasets/{ds_id}/process-map").status_code == 200
    assert client.get(f"/api/datasets/{ds_id}/variants").status_code == 200
    assert client.get(f"/api/datasets/{ds_id}/conformance").status_code == 200
    assert client.post(f"/api/datasets/{ds_id}/ml/train").status_code == 200
    r_pred = client.get(f"/api/datasets/{ds_id}/ml/predictions")
    assert r_pred.status_code == 200
    assert "diagnostics" in r_pred.json()
    assert client.get(f"/api/datasets/{ds_id}/ml/diagnostics").status_code == 200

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
    silver_task = next(t for t in dag_body["tasks"] if t["task_id"] == "silver_clean_events")
    assert silver_task["output"]["quality_report"]["status"] in ("PASS", "WARN")

    r_inv = client.get(f"/api/datasets/{ds_id}/pipeline/status")
    assert r_inv.status_code == 200
    layers = r_inv.json()["layers"]
    assert len(layers["bronze"]) >= 1
    assert len(layers["silver"]) >= 1
    assert len(layers["gold"]) >= 4
