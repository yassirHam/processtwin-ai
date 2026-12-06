from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import f1_score, mean_absolute_error, mean_squared_error, r2_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from xgboost import XGBClassifier, XGBRegressor

MODEL_DIR = Path(__file__).resolve().parents[2] / "artifacts" / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)

CATEGORICAL_FEATURES = ["current_activity", "department", "supplier", "priority"]
NUMERIC_FEATURES = ["elapsed_hours", "step_count", "rework_count", "po_amount", "day_of_week"]


def _build_prefix_dataset(df: pd.DataFrame, sla_threshold_hours: float) -> pd.DataFrame:
    df = df.sort_values(["case_id", "timestamp"])
    rows = []
    for case_id, g in df.groupby("case_id", sort=False):
        start_ts = g["timestamp"].iloc[0]
        end_ts = g["timestamp"].iloc[-1]
        total_hours = (end_ts - start_ts).total_seconds() / 3600.0
        sla_breach = int(total_hours > sla_threshold_hours)
        po_amount = float(g["po_amount"].iloc[0])
        department = str(g["department"].iloc[0])
        supplier = str(g["supplier"].iloc[0])
        priority = str(g["priority"].iloc[0])

        seen: set[str] = set()
        rework_cnt = 0
        # Sample intermediate prefixes (exclude final Payment Executed step)
        events_list = list(g.itertuples(index=False))
        for step_idx, ev in enumerate(events_list[:-1], start=1):
            if ev.activity in seen:
                rework_cnt += 1
            seen.add(ev.activity)
            elapsed = (ev.timestamp - start_ts).total_seconds() / 3600.0
            remaining = max(0.0, total_hours - elapsed)
            rows.append(
                {
                    "case_id": case_id,
                    "current_activity": ev.activity,
                    "elapsed_hours": elapsed,
                    "step_count": step_idx,
                    "rework_count": rework_cnt,
                    "po_amount": po_amount,
                    "department": department,
                    "supplier": supplier,
                    "priority": priority,
                    "day_of_week": int(ev.timestamp.dayofweek),
                    "remaining_hours": remaining,
                    "sla_breach": sla_breach,
                }
            )
    return pd.DataFrame(rows)


def _make_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL_FEATURES),
            ("num", "passthrough", NUMERIC_FEATURES),
        ]
    )


def _model_artifact_path(dataset_id: int) -> Path:
    return MODEL_DIR / f"dataset_{dataset_id}_xgb.joblib"


def train_models(dataset_id: int, df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> dict[str, Any]:
    prefix_df = _build_prefix_dataset(df, sla_threshold_hours)
    if len(prefix_df) < 50:
        raise ValueError("Not enough event prefixes to train ML models.")

    X = prefix_df[CATEGORICAL_FEATURES + NUMERIC_FEATURES]
    y_reg = prefix_df["remaining_hours"].values
    y_cls = prefix_df["sla_breach"].values

    X_train, X_test, yr_train, yr_test, yc_train, yc_test = train_test_split(
        X, y_reg, y_cls, test_size=0.2, random_state=42, stratify=y_cls if len(np.unique(y_cls)) > 1 else None
    )

    prep = _make_preprocessor()
    X_train_t = prep.fit_transform(X_train)
    X_test_t = prep.transform(X_test)

    reg_model = XGBRegressor(
        n_estimators=120,
        max_depth=5,
        learning_rate=0.08,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=2,
    )
    reg_model.fit(X_train_t, yr_train)
    yr_pred = reg_model.predict(X_test_t)
    mae = float(mean_absolute_error(yr_test, yr_pred))
    rmse = float(np.sqrt(mean_squared_error(yr_test, yr_pred)))
    r2 = float(r2_score(yr_test, yr_pred))

    cls_model = XGBClassifier(
        n_estimators=120,
        max_depth=5,
        learning_rate=0.08,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        eval_metric="logloss",
        n_jobs=2,
    )
    cls_model.fit(X_train_t, yc_train)
    yc_prob = cls_model.predict_proba(X_test_t)[:, 1]
    yc_pred = (yc_prob >= 0.5).astype(int)
    roc_auc = float(roc_auc_score(yc_test, yc_prob)) if len(np.unique(yc_test)) > 1 else 0.5
    f1 = float(f1_score(yc_test, yc_pred, zero_division=0))

    # Feature importances aggregated cleanly
    feature_names = list(prep.get_feature_names_out())
    importances = cls_model.feature_importances_
    fi_list = sorted(
        [
            {
                "feature": name.replace("cat__", "").replace("num__", ""),
                "importance": round(float(val), 4),
            }
            for name, val in zip(feature_names, importances)
        ],
        key=lambda x: x["importance"],
        reverse=True,
    )[:12]

    artifact = {
        "prep": prep,
        "reg_model": reg_model,
        "cls_model": cls_model,
        "sla_threshold_hours": sla_threshold_hours,
        "feature_importances": fi_list,
    }
    joblib.dump(artifact, _model_artifact_path(dataset_id))

    return {
        "mae_hours": round(mae, 2),
        "rmse_hours": round(rmse, 2),
        "r2_score": round(r2, 4),
        "roc_auc": round(roc_auc, 4),
        "f1_score": round(f1, 4),
        "feature_importances": fi_list,
    }


def _explain_case_drivers(row: dict[str, Any], breach_prob: float) -> list[str]:
    drivers = []
    if row.get("supplier") in ("Supplier_D", "Supplier_F"):
        drivers.append(f"Slow supplier ({row['supplier']})")
    if float(row.get("elapsed_hours", 0)) >= 48:
        drivers.append(f"Elapsed {round(float(row['elapsed_hours']), 1)}h")
    if int(row.get("rework_count", 0)) > 0:
        drivers.append("Invoice/PO rework detected")
    if float(row.get("po_amount", 0)) >= 20000:
        drivers.append(f"High PO value ({int(row['po_amount']):,} MAD)")
    if row.get("current_activity") == "Manager Approval":
        drivers.append("Queued at Manager Approval")
    if not drivers:
        drivers.append("Elevated cycle variance" if breach_prob >= 0.5 else "On-track standard flow")
    return drivers[:3]


def predict_single_case(dataset_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    path = _model_artifact_path(dataset_id)
    if not path.exists():
        raise FileNotFoundError("ML model has not been trained for this dataset yet.")
    artifact = joblib.load(path)
    X = pd.DataFrame([payload])[CATEGORICAL_FEATURES + NUMERIC_FEATURES]
    X_t = artifact["prep"].transform(X)
    rem_hrs = max(0.0, float(artifact["reg_model"].predict(X_t)[0]))
    breach_prob = float(artifact["cls_model"].predict_proba(X_t)[0, 1])
    risk_tier = "High" if breach_prob >= 0.65 else ("Medium" if breach_prob >= 0.35 else "Low")
    return {
        "predicted_remaining_hrs": round(rem_hrs, 2),
        "predicted_total_hrs": round(rem_hrs + float(payload["elapsed_hours"]), 2),
        "breach_prob": round(breach_prob, 4),
        "risk_tier": risk_tier,
        "drivers": _explain_case_drivers(payload, breach_prob),
    }


def predict_active_cases(dataset_id: int, df: pd.DataFrame, limit: int = 40) -> list[dict[str, Any]]:
    path = _model_artifact_path(dataset_id)
    if not path.exists():
        train_models(dataset_id, df)
    artifact = joblib.load(path)

    # Simulate "active in-flight" snapshots from the most recent cases at mid-process steps
    df_sorted = df.sort_values(["case_id", "timestamp"])
    recent_case_ids = df_sorted["case_id"].unique()[-limit:]
    snapshots = []
    for cid in recent_case_ids:
        g = df_sorted[df_sorted["case_id"] == cid]
        if len(g) < 3:
            continue
        # Take midpoint snapshot (e.g., Manager Approval / Issue PO / Goods Receipt)
        mid = min(len(g) - 2, max(1, len(g) // 2))
        ev = g.iloc[mid]
        start_ts = g.iloc[0]["timestamp"]
        elapsed = (ev["timestamp"] - start_ts).total_seconds() / 3600.0
        rework_cnt = int(len(g.iloc[: mid + 1]) - g.iloc[: mid + 1]["activity"].nunique())
        snapshots.append(
            {
                "case_id": cid,
                "current_activity": ev["activity"],
                "elapsed_hours": round(elapsed, 2),
                "step_count": mid + 1,
                "rework_count": rework_cnt,
                "po_amount": float(ev["po_amount"]),
                "department": str(ev["department"]),
                "supplier": str(ev["supplier"]),
                "priority": str(ev["priority"]),
                "day_of_week": int(ev["timestamp"].dayofweek),
            }
        )

    if not snapshots:
        return []

    snap_df = pd.DataFrame(snapshots)
    X = snap_df[CATEGORICAL_FEATURES + NUMERIC_FEATURES]
    X_t = artifact["prep"].transform(X)
    rem_preds = artifact["reg_model"].predict(X_t)
    prob_preds = artifact["cls_model"].predict_proba(X_t)[:, 1]

    results = []
    for row, rem, prob in zip(snapshots, rem_preds, prob_preds):
        prob_f = float(prob)
        tier = "High" if prob_f >= 0.65 else ("Medium" if prob_f >= 0.35 else "Low")
        results.append(
            {
                **row,
                "predicted_remaining_hrs": round(max(0.0, float(rem)), 2),
                "breach_prob": round(prob_f, 4),
                "risk_tier": tier,
                "drivers": _explain_case_drivers(row, prob_f),
            }
        )

    results.sort(key=lambda r: r["breach_prob"], reverse=True)
    return results
