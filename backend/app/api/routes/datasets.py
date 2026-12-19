from __future__ import annotations

import json
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Dataset
from app.schemas.contracts import DatasetSummary
from app.services.ingestion import ingest_uploaded_bytes, load_sample_dataset

router = APIRouter(prefix="/api/datasets", tags=["datasets"])


@router.get("", response_model=list[DatasetSummary])
def list_datasets(db: Session = Depends(get_db)):
    return db.query(Dataset).order_by(Dataset.created_at.desc()).all()


@router.post("/load-sample", response_model=DatasetSummary)
def load_sample(db: Session = Depends(get_db)):
    try:
        return load_sample_dataset(db)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/upload", response_model=DatasetSummary)
async def upload_dataset(
    file: UploadFile = File(...),
    name: str = Form("Uploaded Event Log"),
    column_mapping: str = Form("{}"),
    sla_threshold_hours: float = Form(240.0),
    db: Session = Depends(get_db),
):
    content = await file.read()
    try:
        mapping = json.loads(column_mapping) if column_mapping else {}
        return ingest_uploaded_bytes(
            db,
            content=content,
            name=name,
            filename=file.filename or "upload.csv",
            column_mapping=mapping,
            sla_threshold_hours=sla_threshold_hours,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
