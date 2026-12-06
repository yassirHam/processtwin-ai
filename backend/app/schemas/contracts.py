from __future__ import annotations

from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field


class DatasetSummary(BaseModel):
    id: int
    name: str
    filename: str
    row_count: int
    case_count: int
    sla_threshold_hours: float
    created_at: datetime


class PredictCaseRequest(BaseModel):
    current_activity: str = "Manager Approval"
    elapsed_hours: float = Field(default=36.0, ge=0.0)
    step_count: int = Field(default=3, ge=1)
    rework_count: int = Field(default=0, ge=0)
    po_amount: float = Field(default=15000.0, ge=0.0)
    department: str = "Operations"
    supplier: str = "Supplier_D"
    priority: str = "Standard"
    day_of_week: int = Field(default=2, ge=0, le=6)


class SimulationScenarioRequest(BaseModel):
    scenario_name: str = "Custom Scenario"
    resource_capacities: dict[str, int] = Field(default_factory=dict)
    auto_approve_threshold: float = Field(default=0.0, ge=0.0)
    rework_reduction_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    speedup_activity: str | None = None
    speedup_pct: float = Field(default=0.0, ge=0.0, le=90.0)
    demand_surge_pct: float = Field(default=0.0, ge=0.0, le=150.0)
    num_cases: int = Field(default=400, ge=100, le=1500)


class AdvisorRequest(BaseModel):
    simulation_run_id: int | None = None
    custom_context: dict[str, Any] | None = None
