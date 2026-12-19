from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Dataset, ModelRun
from app.schemas.contracts import PredictCaseRequest
from app.services.ingestion import get_dataset_dataframe
from app.services.ml_predictor import (
    get_model_diagnostics,
    predict_active_cases,
    predict_single_case,
    train_models,
)

router = APIRouter(prefix="/api/datasets/{dataset_id}/ml", tags=["predictions"])


def _get_dataset_or_404(db: Session, dataset_id: int) -> Dataset:
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail=f"Dataset {dataset_id} not found")
    return ds


@router.post("/train")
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
def get_predictions(dataset_id: int, limit: int = 40, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    latest_run = (
        db.query(ModelRun)
        .filter(ModelRun.dataset_id == dataset_id)
        .order_by(ModelRun.trained_at.desc())
        .first()
    )
    if not latest_run:
        metrics = train_models(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)
        latest_run = ModelRun(
            dataset_id=dataset_id,
            rmse_hours=metrics["rmse_hours"],
            mae_hours=metrics["mae_hours"],
            r2_score=metrics["r2_score"],
            roc_auc=metrics["roc_auc"],
            f1_score=metrics["f1_score"],
            feature_importances_json=json.dumps(metrics["feature_importances"]),
        )
        db.add(latest_run)
        db.commit()
        db.refresh(latest_run)

    cases = predict_active_cases(dataset_id, df, limit=limit)
    diagnostics = get_model_diagnostics(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)
    return {
        "metrics": {
            "mae_hours": latest_run.mae_hours,
            "rmse_hours": latest_run.rmse_hours,
            "r2_score": latest_run.r2_score,
            "roc_auc": latest_run.roc_auc,
            "f1_score": latest_run.f1_score,
            "trained_at": latest_run.trained_at,
        },
        "feature_importances": json.loads(latest_run.feature_importances_json),
        "cases": cases,
        "diagnostics": diagnostics,
    }


@router.get("/diagnostics")
def get_diagnostics(dataset_id: int, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    return get_model_diagnostics(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)


@router.post("/predict-case")
def predict_case(dataset_id: int, payload: PredictCaseRequest, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    try:
        return predict_single_case(dataset_id, payload.model_dump())
    except FileNotFoundError:
        df = get_dataset_dataframe(db, dataset_id)
        train_models(dataset_id, df, sla_threshold_hours=ds.sla_threshold_hours)
        return predict_single_case(dataset_id, payload.model_dump())
