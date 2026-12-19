from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Dataset
from app.services.ingestion import get_dataset_dataframe
from app.services.process_mining import (
    compute_conformance_and_suppliers,
    compute_overview,
    compute_variants_and_resources,
    discover_process_map,
)

router = APIRouter(prefix="/api/datasets/{dataset_id}", tags=["process-mining"])


def _get_dataset_or_404(db: Session, dataset_id: int) -> Dataset:
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail=f"Dataset {dataset_id} not found")
    return ds


@router.get("/overview")
def get_overview(dataset_id: int, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    return compute_overview(df, sla_threshold_hours=ds.sla_threshold_hours)


@router.get("/process-map")
def get_process_map(dataset_id: int, db: Session = Depends(get_db)):
    _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    return discover_process_map(df)


@router.get("/variants")
def get_variants(dataset_id: int, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    return compute_variants_and_resources(df, sla_threshold_hours=ds.sla_threshold_hours)


@router.get("/conformance")
def get_conformance(dataset_id: int, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    return compute_conformance_and_suppliers(df, sla_threshold_hours=ds.sla_threshold_hours)
