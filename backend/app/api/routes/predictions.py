from __future__ import annotations

import json
from functools import wraps

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Dataset, ModelRun
from app.schemas.contracts import PredictCaseRequest
from app.services.ingestion import get_dataset_dataframe
from app.services.ml_predictor import (
    get_model_diagnostics,
    get_model_metrics,
    model_is_current,
    predict_active_cases,
    predict_single_case,
    train_models,
)

router = APIRouter(prefix="/api/datasets/{dataset_id}/ml", tags=["predictions"])


def _validation_errors(handler):
    @wraps(handler)
    def checked(*args, **kwargs):
        try:
            return handler(*args, **kwargs)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    return checked


def _get_dataset_or_404(db: Session, dataset_id: int) -> Dataset:
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail=f"Dataset {dataset_id} not found")
    return ds


@router.post("/train")
@_validation_errors
def train_dataset_models(dataset_id: int, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    metrics = train_models(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)

    run = ModelRun(
        dataset_id=dataset_id,
        rmse_hours=metrics["rmse_hours"],
        mae_hours=metrics["mae_hours"],
        r2_score=metrics["r2_score"],
        roc_auc=metrics["roc_auc"],
        f1_score=metrics["f1_score"],
        feature_importances_json=json.dumps(metrics["feature_importances"]),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return {"model_run_id": run.id, "trained_at": run.trained_at, **metrics}


@router.get("/predictions")
@_validation_errors
def get_predictions(dataset_id: int, limit: int = 40, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    diagnostics = get_model_diagnostics(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)
    metrics = get_model_metrics(dataset_id)
    features = metrics.pop("feature_importances")
    cases = predict_active_cases(dataset_id, df, limit=limit)
    return {
        "metrics": metrics,
        "feature_importances": features,
        "cases": cases,
        "diagnostics": diagnostics,
    }


@router.get("/diagnostics")
@_validation_errors
def get_diagnostics(dataset_id: int, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    return get_model_diagnostics(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)


@router.post("/predict-case")
@_validation_errors
def predict_case(dataset_id: int, payload: PredictCaseRequest, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    if not model_is_current(dataset_id, ds.sla_threshold_hours):
        df = get_dataset_dataframe(db, dataset_id)
        train_models(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)
    return predict_single_case(dataset_id, payload.model_dump())
