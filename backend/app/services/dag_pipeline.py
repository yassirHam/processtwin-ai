"""
Medallion Lakehouse (Bronze -> Silver -> Gold) & DAG Orchestrator for ProcessTwin AI.

Implements a lightweight, deterministic Directed Acyclic Graph (DAG) runner that
materializes immutable Bronze raw snapshots, cleaned Silver event tables, and
analytics-ready Gold marts (Process KPIs, DFG, ML features, SimPy calibration).
"""

from __future__ import annotations

import json
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import Dataset
from app.services.digital_twin import calibrate_from_log
from app.services.ingestion import get_dataset_dataframe, normalize_dataframe
from app.services.llm_advisor import generate_executive_brief
from app.services.ml_predictor import _build_prefix_dataset, train_models
from app.services.process_mining import compute_case_metrics, compute_overview, discover_process_map

LAKEHOUSE_ROOT = Path(__file__).resolve().parents[3] / "data" / "lakehouse"
BRONZE_DIR = LAKEHOUSE_ROOT / "bronze"
SILVER_DIR = LAKEHOUSE_ROOT / "silver"
GOLD_DIR = LAKEHOUSE_ROOT / "gold"

def _mirror_to_minio(bucket: str, key: str, local_path: Path) -> bool:
    """Optionally mirror a Medallion artifact to MinIO S3 if MINIO_ENDPOINT is configured."""
    if not settings.minio_endpoint:
        return False
    try:
        import boto3
        from botocore.client import Config

        s3 = boto3.client(
            "s3",
            endpoint_url=settings.minio_endpoint,
            aws_access_key_id=settings.minio_access_key,
            aws_secret_access_key=settings.minio_secret_key,
            config=Config(signature_version="s3v4"),
            region_name="us-east-1",
        )
        existing = [b["Name"] for b in s3.list_buckets().get("Buckets", [])]
        if bucket not in existing:
            s3.create_bucket(Bucket=bucket)
        s3.upload_file(str(local_path), bucket, key)
        return True
    except Exception:
        return False


def get_dag_blueprint() -> list[dict[str, Any]]:
    """Static 6-node Medallion DAG blueprint with layout positions for React Flow."""
    return [
        {
            "task_id": "bronze_ingest",
            "label": "Bronze Ingest",
            "layer": "bronze",
            "description": "Immutable raw event log snapshot",
            "upstream": [],
            "position": {"x": 40, "y": 150},
        },
        {
            "task_id": "silver_clean_events",
            "label": "Silver Clean & Normalize",
            "layer": "silver",
            "description": "Deduplicate, UTC normalize & compute wait deltas",
            "upstream": ["bronze_ingest"],
            "position": {"x": 310, "y": 150},
        },
        {
            "task_id": "gold_process_kpis",
            "label": "Gold Process KPIs & DFG",
            "layer": "gold",
            "description": "Case KPIs, Directly-Follows Graph & bottleneck scores",
            "upstream": ["silver_clean_events"],
            "position": {"x": 600, "y": 25},
        },
        {
            "task_id": "gold_ml_features",
            "label": "Gold ML Prefix Mart",
            "layer": "gold",
            "description": "In-flight prefix features & XGBoost models",
            "upstream": ["silver_clean_events"],
            "position": {"x": 600, "y": 150},
        },
        {
            "task_id": "gold_twin_calibration",
            "label": "Gold SimPy Calibration",
            "layer": "gold",
            "description": "Calibrate Digital Twin arrival & service distributions",
            "upstream": ["silver_clean_events"],
            "position": {"x": 600, "y": 275},
        },
        {
            "task_id": "gold_executive_brief",
            "label": "Gold Executive AI Brief",
            "layer": "gold",
            "description": "Synthesize root causes, recommendations & ROI",
            "upstream": ["gold_process_kpis", "gold_ml_features", "gold_twin_calibration"],
            "position": {"x": 890, "y": 150},
        },
    ]


@dataclass
class DAGTask:
    task_id: str
    layer: str  # "bronze" | "silver" | "gold"
    description: str
    upstream: list[str] = field(default_factory=list)
    fn: Callable[[dict[str, Any]], dict[str, Any]] | None = None


def topological_sort(tasks: list[DAGTask]) -> list[DAGTask]:
    """Kahn's algorithm for deterministic topological ordering with cycle detection."""
    by_id = {t.task_id: t for t in tasks}
    in_degree = {t.task_id: len(t.upstream) for t in tasks}
    dependents: dict[str, list[str]] = {t.task_id: [] for t in tasks}

    for t in tasks:
        for up in t.upstream:
            if up not in by_id:
                raise ValueError(f"Unknown upstream task '{up}' for '{t.task_id}'")
            dependents[up].append(t.task_id)

    queue = deque([tid for tid, deg in in_degree.items() if deg == 0])
    ordered: list[DAGTask] = []

    while queue:
        curr = queue.popleft()
        ordered.append(by_id[curr])
        for nxt in dependents[curr]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                queue.append(nxt)

    if len(ordered) != len(tasks):
        raise ValueError("Cycle detected in Medallion DAG definition.")
    return ordered


def run_medallion_dag(db: Session, dataset_id: int) -> dict[str, Any]:
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise ValueError(f"Dataset {dataset_id} not found")

    ctx: dict[str, Any] = {
        "dataset": ds,
        "sla_threshold_hours": ds.sla_threshold_hours,
        "started_at": datetime.now(timezone.utc).isoformat(),
    }

    def task_bronze_ingest(c: dict[str, Any]) -> dict[str, Any]:
        raw_df = get_dataset_dataframe(db, dataset_id)
        out_path = BRONZE_DIR / f"dataset_{dataset_id}_raw.csv"
        raw_df.to_csv(out_path, index=False)
        mirrored = _mirror_to_minio("bronze", out_path.name, out_path)
        c["bronze_df"] = raw_df
        return {"artifact": str(out_path.name), "rows": len(raw_df), "minio_synced": mirrored}

    def task_silver_clean(c: dict[str, Any]) -> dict[str, Any]:
        raw_df = c["bronze_df"]
        raw_count = len(raw_df)
        parsed_ts = pd.to_datetime(raw_df["timestamp"], utc=True, errors="coerce") if "timestamp" in raw_df.columns else pd.Series(dtype="datetime64[ns, UTC]")
        dropped_invalid_ts = int(parsed_ts.isna().sum()) if raw_count else 0

        silver_df = normalize_dataframe(raw_df)
        before_dedup = len(silver_df)
        silver_df = silver_df.drop_duplicates(subset=["case_id", "activity", "timestamp", "resource"])
        duplicates_removed = int(before_dedup - len(silver_df))

        silver_df["next_ts"] = silver_df.groupby("case_id")["timestamp"].shift(-1)
        silver_df["transition_wait_hrs"] = (
            (silver_df["next_ts"] - silver_df["timestamp"]).dt.total_seconds().fillna(0.0) / 3600.0
        ).clip(lower=0.0)

        warnings: list[str] = []
        if dropped_invalid_ts > 0:
            warnings.append(f"Quarantined {dropped_invalid_ts} rows with invalid or null timestamps.")
        if duplicates_removed > 0:
            warnings.append(f"Removed {duplicates_removed} duplicate event records.")
        if raw_count > 0 and (dropped_invalid_ts / raw_count) > 0.05:
            warnings.append("Invalid timestamp ratio exceeds 5% threshold — verify upstream ERP export.")

        quality_report = {
            "dataset_id": dataset_id,
            "timezone_standard": "UTC (UTC+00:00 ISO-8601)",
            "raw_rows": int(raw_count),
            "valid_rows": int(len(silver_df)),
            "dropped_invalid_timestamps": dropped_invalid_ts,
            "duplicates_removed": duplicates_removed,
            "unique_cases": int(silver_df["case_id"].nunique()),
            "utc_standardized_pct": round(100.0 * len(silver_df) / max(1, raw_count), 2),
            "status": "WARN" if warnings else "PASS",
            "warnings": warnings,
        }

        out_path = SILVER_DIR / f"dataset_{dataset_id}_events_clean.csv"
        silver_df.drop(columns=["next_ts"]).to_csv(out_path, index=False)
        mirrored = _mirror_to_minio("silver", out_path.name, out_path)

        qr_path = SILVER_DIR / f"dataset_{dataset_id}_quality_report.json"
        qr_path.write_text(json.dumps(quality_report, indent=2), encoding="utf-8")
        _mirror_to_minio("silver", qr_path.name, qr_path)

        c["silver_df"] = silver_df.drop(columns=["next_ts"])
        c["quality_report"] = quality_report
        return {
            "artifact": str(out_path.name),
            "quality_artifact": str(qr_path.name),
            "rows": len(silver_df),
            "cases": int(silver_df["case_id"].nunique()),
            "quality_status": quality_report["status"],
            "quality_report": quality_report,
            "minio_synced": mirrored,
        }

    def task_gold_process_kpis(c: dict[str, Any]) -> dict[str, Any]:
        df = c["silver_df"]
        sla = c["sla_threshold_hours"]
        cases_df = compute_case_metrics(df, sla)
        overview = compute_overview(df, sla)
        pm = discover_process_map(df)

        kpi_path = GOLD_DIR / f"dataset_{dataset_id}_case_kpis.csv"
        cases_df.to_csv(kpi_path, index=False)
        _mirror_to_minio("gold", kpi_path.name, kpi_path)

        dfg_path = GOLD_DIR / f"dataset_{dataset_id}_dfg_bottlenecks.json"
        dfg_path.write_text(json.dumps({"overview": overview, "process_map": pm}, indent=2), encoding="utf-8")
        _mirror_to_minio("gold", dfg_path.name, dfg_path)

        c["overview"] = overview
        c["process_map"] = pm
        return {
            "artifacts": [kpi_path.name, dfg_path.name],
            "top_bottleneck": pm["bottlenecks"][0]["activity"] if pm["bottlenecks"] else None,
        }

    def task_gold_ml_mart(c: dict[str, Any]) -> dict[str, Any]:
        df = c["silver_df"]
        sla = c["sla_threshold_hours"]
        prefixes = _build_prefix_dataset(df, sla)
        feat_path = GOLD_DIR / f"dataset_{dataset_id}_ml_prefixes.csv"
        prefixes.to_csv(feat_path, index=False)
        _mirror_to_minio("gold", feat_path.name, feat_path)
        metrics = train_models(dataset_id, df, sla_threshold_hours=sla)
        c["ml_metrics"] = metrics
        return {"artifact": feat_path.name, "prefixes": len(prefixes), "roc_auc": metrics["roc_auc"]}

    def task_gold_twin_calibration(c: dict[str, Any]) -> dict[str, Any]:
        cal = calibrate_from_log(c["silver_df"], c["sla_threshold_hours"])
        cal_summary = {k: v for k, v in cal.items() if k != "po_amounts"}
        cal_path = GOLD_DIR / f"dataset_{dataset_id}_twin_calibration.json"
        cal_path.write_text(json.dumps(cal_summary, indent=2), encoding="utf-8")
        _mirror_to_minio("gold", cal_path.name, cal_path)
        c["calibration"] = cal_summary
        return {"artifact": cal_path.name, "interarrival_hrs": round(cal["interarrival_hrs"], 2)}

    def task_gold_executive_brief(c: dict[str, Any]) -> dict[str, Any]:
        brief = generate_executive_brief(
            {
                "dataset_name": ds.name,
                "overview": c["overview"],
                "bottlenecks": c["process_map"]["bottlenecks"][:3],
                "rework_loops": c["process_map"]["rework_loops"][:3],
            }
        )
        brief_path = GOLD_DIR / f"dataset_{dataset_id}_executive_brief.json"
        brief_path.write_text(json.dumps(brief, indent=2), encoding="utf-8")
        _mirror_to_minio("gold", brief_path.name, brief_path)
        return {"artifact": brief_path.name, "provider": brief["provider"]}

    tasks = [
        DAGTask("bronze_ingest", "bronze", "Snapshot immutable raw event log", [], task_bronze_ingest),
        DAGTask("silver_clean_events", "silver", "Deduplicate, normalize UTC & compute transitions", ["bronze_ingest"], task_silver_clean),
        DAGTask("gold_process_kpis", "gold", "Materialize case KPIs, DFG & bottleneck scores", ["silver_clean_events"], task_gold_process_kpis),
        DAGTask("gold_ml_features", "gold", "Build prefix feature mart & train XGBoost models", ["silver_clean_events"], task_gold_ml_mart),
        DAGTask("gold_twin_calibration", "gold", "Calibrate SimPy Digital Twin distributions", ["silver_clean_events"], task_gold_twin_calibration),
        DAGTask(
            "gold_executive_brief",
            "gold",
            "Synthesize executive diagnosis & action plan",
            ["gold_process_kpis", "gold_ml_features", "gold_twin_calibration"],
            task_gold_executive_brief,
        ),
    ]

    ordered = topological_sort(tasks)
    execution_log = []
    t_total = time.perf_counter()

    for task in ordered:
        t0 = time.perf_counter()
        meta = task.fn(ctx) if task.fn else {}
        duration_ms = round((time.perf_counter() - t0) * 1000.0, 1)
        execution_log.append(
            {
                "task_id": task.task_id,
                "layer": task.layer,
                "description": task.description,
                "upstream": task.upstream,
                "status": "success",
                "duration_ms": duration_ms,
                "output": meta,
            }
        )

    return {
        "dataset_id": dataset_id,
        "architecture": "Medallion (Bronze -> Silver -> Gold)",
        "total_duration_ms": round((time.perf_counter() - t_total) * 1000.0, 1),
        "execution_order": [t.task_id for t in ordered],
        "tasks": execution_log,
    }


for _d in (BRONZE_DIR, SILVER_DIR, GOLD_DIR):
    _d.mkdir(parents=True, exist_ok=True)


def get_lakehouse_inventory(dataset_id: int) -> dict[str, Any]:
    def list_layer(folder: Path) -> list[dict[str, Any]]:
        return [
            {"file": p.name, "bytes": p.stat().st_size}
            for p in sorted(folder.glob(f"dataset_{dataset_id}_*"))
        ]

    return {
        "dataset_id": dataset_id,
        "storage_backend": "minio+local" if settings.minio_endpoint else "local-lakehouse",
        "minio_console_url": "http://localhost:9001" if settings.minio_endpoint else None,
        "airflow_url": "http://localhost:8080",
        "dag_blueprint": get_dag_blueprint(),
        "layers": {
            "bronze": list_layer(BRONZE_DIR),
            "silver": list_layer(SILVER_DIR),
            "gold": list_layer(GOLD_DIR),
        },
    }
