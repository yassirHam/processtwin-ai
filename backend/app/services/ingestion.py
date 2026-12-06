from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Any

import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import Dataset, EventLog

REQUIRED_COLUMNS = ["case_id", "activity", "timestamp", "resource"]
OPTIONAL_DEFAULTS: dict[str, Any] = {
    "cost": 0.0,
    "po_amount": 0.0,
    "department": "General",
    "supplier": "Unknown",
    "priority": "Standard",
}


def normalize_dataframe(df: pd.DataFrame, column_mapping: dict[str, str] | None = None) -> pd.DataFrame:
    df = df.copy()
    if column_mapping:
        rename_map = {src: dst for dst, src in column_mapping.items() if src in df.columns}
        df = df.rename(columns=rename_map)

    missing = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {', '.join(missing)}")

    df["case_id"] = df["case_id"].astype(str).str.strip()
    df["activity"] = df["activity"].astype(str).str.strip()
    df["resource"] = df["resource"].fillna("Unknown").astype(str).str.strip()
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True, errors="coerce")
    df = df.dropna(subset=["case_id", "activity", "timestamp"])

    for col, default in OPTIONAL_DEFAULTS.items():
        if col not in df.columns:
            df[col] = default
        elif col in ("cost", "po_amount"):
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
        else:
            df[col] = df[col].fillna(default).astype(str).str.strip()

    df = df.sort_values(["case_id", "timestamp"]).reset_index(drop=True)
    return df


def ingest_dataframe(
    db: Session,
    df: pd.DataFrame,
    name: str,
    filename: str,
    column_mapping: dict[str, str] | None = None,
    sla_threshold_hours: float | None = None,
) -> Dataset:
    norm = normalize_dataframe(df, column_mapping)
    dataset = Dataset(
        name=name,
        filename=filename,
        row_count=int(len(norm)),
        case_count=int(norm["case_id"].nunique()),
        column_mapping_json=json.dumps(column_mapping or {}),
        sla_threshold_hours=sla_threshold_hours or settings.default_sla_threshold_hours,
    )
    db.add(dataset)
    db.flush()

    records = [
        {
            "dataset_id": dataset.id,
            "case_id": row.case_id,
            "activity": row.activity,
            "timestamp": row.timestamp.to_pydatetime(),
            "resource": row.resource,
            "cost": float(row.cost),
            "po_amount": float(row.po_amount),
            "department": row.department,
            "supplier": row.supplier,
            "priority": row.priority,
        }
        for row in norm.itertuples(index=False)
    ]
    db.bulk_insert_mappings(EventLog, records)
    db.commit()
    db.refresh(dataset)
    return dataset


def ingest_csv_bytes(
    db: Session,
    content: bytes,
    name: str,
    filename: str,
    column_mapping: dict[str, str] | None = None,
    sla_threshold_hours: float | None = None,
) -> Dataset:
    df = pd.read_csv(io.BytesIO(content))
    return ingest_dataframe(db, df, name, filename, column_mapping, sla_threshold_hours)


def load_sample_dataset(db: Session) -> Dataset:
    sample_path = Path(settings.sample_data_path)
    if not sample_path.exists():
        raise FileNotFoundError(f"Sample dataset not found at {sample_path}")
    df = pd.read_csv(sample_path)
    return ingest_dataframe(
        db,
        df,
        name="Procurement P2P Sample (1,500 Cases)",
        filename=sample_path.name,
        sla_threshold_hours=settings.default_sla_threshold_hours,
    )


def get_dataset_dataframe(db: Session, dataset_id: int) -> pd.DataFrame:
    rows = (
        db.query(
            EventLog.case_id,
            EventLog.activity,
            EventLog.timestamp,
            EventLog.resource,
            EventLog.cost,
            EventLog.po_amount,
            EventLog.department,
            EventLog.supplier,
            EventLog.priority,
        )
        .filter(EventLog.dataset_id == dataset_id)
        .order_by(EventLog.case_id, EventLog.timestamp)
        .all()
    )
    if not rows:
        return pd.DataFrame(columns=REQUIRED_COLUMNS + list(OPTIONAL_DEFAULTS.keys()))
    df = pd.DataFrame(
        rows,
        columns=[
            "case_id",
            "activity",
            "timestamp",
            "resource",
            "cost",
            "po_amount",
            "department",
            "supplier",
            "priority",
        ],
    )
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    return df
