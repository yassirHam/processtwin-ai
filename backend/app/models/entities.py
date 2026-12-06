from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Dataset(Base):
    __tablename__ = "datasets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    row_count: Mapped[int] = mapped_column(Integer, default=0)
    case_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    column_mapping_json: Mapped[str] = mapped_column(Text, default="{}")
    sla_threshold_hours: Mapped[float] = mapped_column(Float, default=240.0)

    events: Mapped[list["EventLog"]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )
    model_runs: Mapped[list["ModelRun"]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )
    simulation_runs: Mapped[list["SimulationRun"]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )


class EventLog(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("datasets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    case_id: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    activity: Mapped[str] = mapped_column(String(160), nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    resource: Mapped[str] = mapped_column(String(120), default="Unknown")
    cost: Mapped[float] = mapped_column(Float, default=0.0)
    po_amount: Mapped[float] = mapped_column(Float, default=0.0)
    department: Mapped[str] = mapped_column(String(100), default="General")
    supplier: Mapped[str] = mapped_column(String(120), default="Unknown")
    priority: Mapped[str] = mapped_column(String(40), default="Standard")

    dataset: Mapped["Dataset"] = relationship(back_populates="events")

    __table_args__ = (Index("ix_events_dataset_case", "dataset_id", "case_id"),)


class ModelRun(Base):
    __tablename__ = "model_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("datasets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    rmse_hours: Mapped[float] = mapped_column(Float, nullable=False)
    mae_hours: Mapped[float] = mapped_column(Float, nullable=False)
    r2_score: Mapped[float] = mapped_column(Float, default=0.0)
    roc_auc: Mapped[float] = mapped_column(Float, nullable=False)
    f1_score: Mapped[float] = mapped_column(Float, default=0.0)
    feature_importances_json: Mapped[str] = mapped_column(Text, default="[]")
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    dataset: Mapped["Dataset"] = relationship(back_populates="model_runs")


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("datasets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    scenario_name: Mapped[str] = mapped_column(String(200), nullable=False)
    parameters_json: Mapped[str] = mapped_column(Text, default="{}")
    baseline_kpis_json: Mapped[str] = mapped_column(Text, default="{}")
    simulated_kpis_json: Mapped[str] = mapped_column(Text, default="{}")
    delta_summary_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    dataset: Mapped["Dataset"] = relationship(back_populates="simulation_runs")
