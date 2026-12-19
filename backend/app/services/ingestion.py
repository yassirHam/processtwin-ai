from __future__ import annotations

import io
import json
import xml.etree.ElementTree as ET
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


def parse_xes_bytes(content: bytes) -> pd.DataFrame:
    """Parse an IEEE XES 1.0/2.0 XML event log into a flat event-log DataFrame."""
    root = ET.fromstring(content)

    def _strip_ns(tag: str) -> str:
        return tag.split("}", 1)[-1] if "}" in tag else tag

    def _extract_attrs(elem: ET.Element) -> dict[str, Any]:
        attrs: dict[str, Any] = {}
        for child in elem:
            t = _strip_ns(child.tag)
            if t in ("string", "date", "int", "float", "boolean", "id"):
                k = child.attrib.get("key")
                v = child.attrib.get("value")
                if k is not None and v is not None:
                    attrs[k] = v
        return attrs

    rows: list[dict[str, Any]] = []
    trace_idx = 0
    for child in root:
        if _strip_ns(child.tag) != "trace":
            continue
        trace_idx += 1
        t_attrs = _extract_attrs(child)
        case_id = str(t_attrs.get("concept:name") or f"CASE_{trace_idx:04d}")
        for ev in child:
            if _strip_ns(ev.tag) != "event":
                continue
            e_attrs = _extract_attrs(ev)
            merged = {**t_attrs, **e_attrs}
            rows.append(
                {
                    "case_id": case_id,
                    "activity": merged.get("concept:name", "Unknown Activity"),
                    "timestamp": merged.get("time:timestamp"),
                    "resource": merged.get("org:resource", "Unknown"),
                    "cost": merged.get("cost:total", merged.get("cost", 0.0)),
                    "po_amount": merged.get("po_amount", merged.get("amount", 0.0)),
                    "department": merged.get("department", merged.get("org:group", "General")),
                    "supplier": merged.get("supplier", "Unknown"),
                    "priority": merged.get("priority", "Standard"),
                }
            )
    if not rows:
        raise ValueError("No <trace>/<event> records found in XES file.")
    return pd.DataFrame(rows)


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


def ingest_uploaded_bytes(
    db: Session,
    content: bytes,
    name: str,
    filename: str,
    column_mapping: dict[str, str] | None = None,
    sla_threshold_hours: float | None = None,
) -> Dataset:
    lower = (filename or "").lower()
    if lower.endswith(".xes") or lower.endswith(".xml"):
        df = parse_xes_bytes(content)
        return ingest_dataframe(db, df, name, filename, column_mapping=None, sla_threshold_hours=sla_threshold_hours)
    return ingest_csv_bytes(db, content, name, filename, column_mapping, sla_threshold_hours)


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
