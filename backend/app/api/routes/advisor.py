from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Dataset, SimulationRun
from app.schemas.contracts import AdvisorRequest
from app.services.ml_predictor import get_model_metrics, model_is_current
from app.services.ingestion import get_dataset_dataframe
from app.services.llm_advisor import generate_executive_brief
from app.services.process_mining import compute_overview, discover_process_map

router = APIRouter(prefix="/api/datasets/{dataset_id}", tags=["advisor"])


def _get_dataset_or_404(db: Session, dataset_id: int) -> Dataset:
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail=f"Dataset {dataset_id} not found")
    return ds


@router.post("/advisor/generate")
def generate_advisor_brief(
    dataset_id: int,
    payload: AdvisorRequest | None = None,
    db: Session = Depends(get_db),
):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    overview = compute_overview(df, sla_threshold_hours=ds.sla_threshold_hours)
    pm = discover_process_map(df)

    sim_delta = None
    if payload and payload.simulation_run_id:
        sim = db.query(SimulationRun).filter(SimulationRun.id == payload.simulation_run_id).first()
        if sim:
            sim_delta = {
                "scenario_name": sim.scenario_name,
                "delta": json.loads(sim.delta_summary_json),
            }

    context = {
        "dataset_name": ds.name,
        "overview": overview,
        "bottlenecks": pm["bottlenecks"][:3],
        "rework_loops": pm["rework_loops"][:3],
        "latest_simulation": sim_delta,
    }
    return generate_executive_brief(context)


@router.get("/export-report")
def export_report(dataset_id: int, db: Session = Depends(get_db)):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    overview = compute_overview(df, sla_threshold_hours=ds.sla_threshold_hours)
    pm = discover_process_map(df)

    latest_model = get_model_metrics(dataset_id) if model_is_current(dataset_id, ds.sla_threshold_hours) else None
    sims = (
        db.query(SimulationRun)
        .filter(SimulationRun.dataset_id == dataset_id)
        .order_by(SimulationRun.created_at.desc())
        .limit(10)
        .all()
    )

    return {
        "dataset": {
            "id": ds.id,
            "name": ds.name,
            "case_count": ds.case_count,
            "row_count": ds.row_count,
        },
        "overview": overview,
        "top_bottlenecks": pm["bottlenecks"][:5],
        "rework_loops": pm["rework_loops"],
        "ml_metrics": (
            {
                "mae_hours": latest_model["mae_hours"],
                "rmse_hours": latest_model["rmse_hours"],
                "r2_score": latest_model["r2_score"],
                "roc_auc": latest_model["roc_auc"],
                "f1_score": latest_model["f1_score"],
            }
            if latest_model
            else None
        ),
        "simulations": [
            {
                "scenario_name": s.scenario_name,
                "parameters": json.loads(s.parameters_json),
                "delta": json.loads(s.delta_summary_json),
            }
            for s in sims
        ],
    }
