"""
Apache Airflow DAG for ProcessTwin AI Medallion Lakehouse (Bronze -> Silver -> Gold).
Triggers the FastAPI Medallion pipeline or runs step-by-step against the backend API.
Visible in Airflow Web UI at http://localhost:8080 when started with:
  docker compose --profile orchestration up
"""

from __future__ import annotations

from datetime import datetime, timedelta
import urllib.request
import json

from airflow import DAG
from airflow.operators.python import PythonOperator

BACKEND_URL = "http://backend:8000"


def _post(path: str, payload: dict | None = None) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else b""
    req = urllib.request.Request(
        f"{BACKEND_URL}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _get(path: str) -> dict:
    with urllib.request.urlopen(f"{BACKEND_URL}{path}", timeout=120) as resp:
        return json.loads(resp.read().decode("utf-8"))


def bronze_load_sample(**context):
    ds = _post("/api/datasets/load-sample")
    context["ti"].xcom_push(key="dataset_id", value=ds["id"])
    return ds


def silver_run_medallion_pipeline(**context):
    ds_id = context["ti"].xcom_pull(task_ids="bronze_ingest", key="dataset_id")
    return _post(f"/api/datasets/{ds_id}/pipeline/run")


def gold_mine_process(**context):
    ds_id = context["ti"].xcom_pull(task_ids="bronze_ingest", key="dataset_id")
    return _get(f"/api/datasets/{ds_id}/process-map")


def gold_train_xgboost(**context):
    ds_id = context["ti"].xcom_pull(task_ids="bronze_ingest", key="dataset_id")
    return _post(f"/api/datasets/{ds_id}/ml/train")


def gold_run_digital_twin(**context):
    ds_id = context["ti"].xcom_pull(task_ids="bronze_ingest", key="dataset_id")
    return _post(
        f"/api/datasets/{ds_id}/simulate",
        {
            "scenario_name": "Airflow Scheduled Combined Optimization",
            "auto_approve_threshold": 5000,
            "rework_reduction_pct": 60,
            "resource_capacities": {"Manager Approval": 3},
            "num_cases": 400,
        },
    )


def gold_generate_brief(**context):
    ds_id = context["ti"].xcom_pull(task_ids="bronze_ingest", key="dataset_id")
    return _post(f"/api/datasets/{ds_id}/advisor/generate", {})


with DAG(
    dag_id="processtwin_medallion_p2p",
    description="ProcessTwin AI Medallion Lakehouse (Bronze -> Silver -> Gold) P2P Pipeline",
    start_date=datetime(2026, 1, 1),
    schedule="@daily",
    catchup=False,
    default_args={"retries": 1, "retry_delay": timedelta(minutes=2)},
    tags=["processtwin", "medallion", "p2p", "digital-twin"],
) as dag:
    t_bronze = PythonOperator(task_id="bronze_ingest", python_callable=bronze_load_sample)
    t_silver = PythonOperator(task_id="silver_clean_events", python_callable=silver_run_medallion_pipeline)
    t_gold_kpi = PythonOperator(task_id="gold_process_kpis", python_callable=gold_mine_process)
    t_gold_ml = PythonOperator(task_id="gold_ml_features", python_callable=gold_train_xgboost)
    t_gold_twin = PythonOperator(task_id="gold_twin_calibration", python_callable=gold_run_digital_twin)
    t_gold_brief = PythonOperator(task_id="gold_executive_brief", python_callable=gold_generate_brief)

    t_bronze >> t_silver >> [t_gold_kpi, t_gold_ml, t_gold_twin] >> t_gold_brief
