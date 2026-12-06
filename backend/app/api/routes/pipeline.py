from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.dag_pipeline import get_lakehouse_inventory, run_medallion_dag

router = APIRouter(prefix="/api/datasets/{dataset_id}/pipeline", tags=["medallion-dag"])


@router.post("/run")
def execute_pipeline(dataset_id: int, db: Session = Depends(get_db)):
    try:
        return run_medallion_dag(db, dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/status")
def pipeline_inventory(dataset_id: int):
    return get_lakehouse_inventory(dataset_id)
