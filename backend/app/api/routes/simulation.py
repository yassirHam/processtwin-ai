from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Dataset, SimulationRun
from app.schemas.contracts import SimulationScenarioRequest
from app.services.digital_twin import run_digital_twin_simulation
from app.services.ingestion import get_dataset_dataframe

router = APIRouter(prefix="/api/datasets/{dataset_id}", tags=["digital-twin"])


def _get_dataset_or_404(db: Session, dataset_id: int) -> Dataset:
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail=f"Dataset {dataset_id} not found")
    return ds


@router.post("/simulate")
def simulate_scenario(
    dataset_id: int,
    payload: SimulationScenarioRequest,
    db: Session = Depends(get_db),
):
    ds = _get_dataset_or_404(db, dataset_id)
    df = get_dataset_dataframe(db, dataset_id)
    result = run_digital_twin_simulation(
        df, scenario=payload.model_dump(), sla_threshold_hours=ds.sla_threshold_hours
    )

    run = SimulationRun(
        dataset_id=dataset_id,
        scenario_name=payload.scenario_name,
        parameters_json=json.dumps(payload.model_dump()),
        baseline_kpis_json=json.dumps(result["baseline"]),
        simulated_kpis_json=json.dumps(result["simulated"]),
        delta_summary_json=json.dumps(result["delta"]),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    return {
        "simulation_run_id": run.id,
        "scenario_name": run.scenario_name,
        "created_at": run.created_at,
        **result,
    }


@router.get("/simulations")
def list_simulations(dataset_id: int, db: Session = Depends(get_db)):
    _get_dataset_or_404(db, dataset_id)
    runs = (
        db.query(SimulationRun)
        .filter(SimulationRun.dataset_id == dataset_id)
        .order_by(SimulationRun.created_at.desc())
        .limit(20)
        .all()
    )
    return [
        {
            "id": r.id,
            "scenario_name": r.scenario_name,
            "parameters": json.loads(r.parameters_json),
            "baseline": json.loads(r.baseline_kpis_json),
            "simulated": json.loads(r.simulated_kpis_json),
            "delta": json.loads(r.delta_summary_json),
            "created_at": r.created_at,
        }
        for r in runs
    ]
