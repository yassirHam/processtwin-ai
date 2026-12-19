"""Regression tests for uncertainty and volume-driven congestion."""
from pathlib import Path
import sys

import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.digital_twin import _mean_ci95, run_digital_twin_simulation


def test_replication_interval_uses_student_t():
    # mean 3, standard error sqrt(0.5), t critical value 2.776 for four degrees of freedom
    assert _mean_ci95([1, 2, 3, 4, 5]) == [1.04, 4.96]
    assert _mean_ci95([7] * 5) == [7, 7]


def test_surge_keeps_staff_speed_fixed_and_accounts_for_losses():
    df = pd.read_csv(ROOT / "data" / "sample_procurement_p2p.csv")
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    run = run_digital_twin_simulation(df, {"demand_surge_pct": 60, "num_cases": 400})
    base, surge = run["baseline"], run["simulated"]
    assert surge["wait_by_activity"]["Manager Approval"] > 1.5 * base["wait_by_activity"]["Manager Approval"]
    assert surge["avg_cycle_hrs"] > base["avg_cycle_hrs"]
    assert surge["sla_compliance_pct"] < base["sla_compliance_pct"]
    for key, mean in [
        ("baseline_cycle_ci95_hrs", base["avg_cycle_hrs"]),
        ("cycle_time_ci95_hrs", surge["avg_cycle_hrs"]),
        ("sla_compliance_ci95_pct", surge["sla_compliance_pct"]),
    ]:
        low, high = run["monte_carlo"][key]
        assert low < mean < high
    loss_per_case = (
        surge["avg_case_cost"] - base["avg_case_cost"]
        + 45 * (surge["avg_cycle_hrs"] - base["avg_cycle_hrs"])
    )
    annual_impact = run["delta"]["net_annual_impact_mad"]
    assert annual_impact < 0
    assert annual_impact == pytest.approx(-loss_per_case * base["throughput_per_month"] * 12, abs=0.01)


def test_history_round_trips_diagnostics_and_reads_legacy_runs(monkeypatch):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from app.api.routes import simulation
    from app.core.database import Base
    from app.models.entities import Dataset, SimulationRun
    from app.schemas.contracts import SimulationScenarioRequest

    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    df = pd.read_csv(ROOT / "data" / "sample_procurement_p2p.csv")
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    monkeypatch.setattr(simulation, "get_dataset_dataframe", lambda db, dataset_id: df)
    with Session(engine) as db:
        db.add(Dataset(id=1, name="Sample", filename="sample.csv"))
        db.add(SimulationRun(dataset_id=1, scenario_name="Legacy", simulated_kpis_json='{"avg_cycle_hrs": 100}'))
        db.commit()
        payload = SimulationScenarioRequest(scenario_name="New", num_cases=100)
        result = simulation.simulate_scenario(1, payload, db)
        runs = {row["scenario_name"]: row for row in simulation.list_simulations(1, db)}
        assert runs["Legacy"]["simulated"] == {"avg_cycle_hrs": 100}
        assert "monte_carlo" not in runs["Legacy"]
        assert "calibration" not in runs["Legacy"]
        for field in ("baseline", "simulated", "delta", "monte_carlo", "calibration"):
            assert runs["New"][field] == result[field]
