from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import f1_score, mean_absolute_error, mean_squared_error, r2_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold, train_test_split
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


def model_is_current(dataset_id: int, sla_threshold_hours: float) -> bool:
    path = _model_artifact_path(dataset_id)
    if not path.exists():
        return False
    artifact = joblib.load(path)
    return "metrics" in artifact and artifact["sla_threshold_hours"] == sla_threshold_hours


def get_model_metrics(dataset_id: int) -> dict[str, Any]:
    """Use the same model version for scores, explanations and predictions."""
    artifact = joblib.load(_model_artifact_path(dataset_id))
    return {**artifact["metrics"], "feature_importances": artifact["feature_importances"]}


def _order_splits(orders: pd.DataFrame):
    """Split order IDs once, then expand them to prefix rows during evaluation."""
    labels = orders["sla_breach"]
    counts = labels.value_counts()
    if len(counts) < 2 or counts.min() < 2:
        raise ValueError("Training requires at least two late and two on-time orders.")
    train, test = train_test_split(
        orders.index, test_size=max(2, int(np.ceil(len(orders) / 5))),
        random_state=42, stratify=labels,
    )
    if labels.loc[test].nunique() < 2:
        # Stratification can round a very rare outcome down to zero test orders.
        rare = labels.loc[train].loc[lambda s: s != labels.loc[test].iloc[0]].index[0]
        train = train.drop(rare).append(test[:1])
        test = test[1:].append(pd.Index([rare]))
    folds = []
    if counts.min() >= 5:
        splitter = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
        folds = [(orders.index[a], orders.index[b]) for a, b in splitter.split(orders, labels)]

    # Labels for orders still open at the cutoff would not yet be available.
    cutoff = orders["start"].sort_values().iloc[-len(test)]
    earlier = orders.index[orders["end"] < cutoff]
    later = orders.index[orders["start"] >= cutoff]
    return train, test, folds, earlier, later, cutoff


def train_models(dataset_id: int, df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> dict[str, Any]:
    prefix_df = _build_prefix_dataset(df, sla_threshold_hours)
    if len(prefix_df) < 50:
        raise ValueError("Not enough event prefixes to train ML models.")

    X = prefix_df[CATEGORICAL_FEATURES + NUMERIC_FEATURES]
    y_reg = prefix_df["remaining_hours"].values
    y_cls = prefix_df["sla_breach"].values
    orders = prefix_df.groupby("case_id")[["sla_breach"]].first()
    orders = orders.join(df.groupby("case_id")["timestamp"].agg(start="min", end="max"))
    train, test, folds, earlier, later, cutoff = _order_splits(orders)

    def evaluate(train_ids, test_ids):
        tr = prefix_df["case_id"].isin(train_ids).to_numpy()
        va = prefix_df["case_id"].isin(test_ids).to_numpy()
        prep = _make_preprocessor()
        x_train = prep.fit_transform(X.loc[tr])
        x_test = prep.transform(X.loc[va])
        params = dict(n_estimators=120, max_depth=5, learning_rate=0.08,
                      subsample=0.85, colsample_bytree=0.85, random_state=42, n_jobs=2)
        reg = XGBRegressor(**params).fit(x_train, y_reg[tr])
        cls = XGBClassifier(**params, eval_metric="logloss").fit(x_train, y_cls[tr])
        remaining = np.maximum(0.0, reg.predict(x_test))
        prob = cls.predict_proba(x_test)[:, 1]
        scores = {
            "mae_hours": float(mean_absolute_error(y_reg[va], remaining)),
            "rmse_hours": float(np.sqrt(mean_squared_error(y_reg[va], remaining))),
            "r2_score": float(r2_score(y_reg[va], remaining)),
            "roc_auc": float(roc_auc_score(y_cls[va], prob)),
            "f1_score": float(f1_score(y_cls[va], prob >= 0.5, zero_division=0)),
        }
        return scores, prep, reg, cls, va, remaining, prob

    def rounded(scores):
        return {key: round(value, 2 if key.endswith("_hours") else 4)
                for key, value in scores.items()}

    scores, prep, reg_model, cls_model, mask, yr_pred, yc_prob = evaluate(train, test)
    X_test, yc_test = X.loc[mask], y_cls[mask]
    validation = {"train_orders": len(train), "test_orders": len(test), "chronological": None}
    if all(orders.loc[ids, "sla_breach"].nunique() == 2 for ids in (earlier, later)):
        validation["chronological"] = {
            **rounded(evaluate(earlier, later)[0]),
            "cutoff": cutoff.isoformat(),
            "train_orders": len(earlier),
            "test_orders": len(later),
            "purged_orders": len(orders) - len(earlier) - len(later),
        }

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

    cv_scores = [evaluate(a, b)[0] for a, b in folds]
    cv_stability = {"folds": len(cv_scores)}
    for metric, name, digits in (("roc_auc", "roc_auc", 4), ("f1_score", "f1", 4), ("mae_hours", "mae", 2)):
        values = [fold[metric] for fold in cv_scores] or [scores[metric]]
        cv_stability[name + "_mean"] = round(float(np.mean(values)), digits)
        cv_stability[name + "_std"] = round(float(np.std(values)), digits)

    # Segmented calibration breakdowns (supplier & department) on held-out test set
    eval_df = X_test.copy()
    eval_df["actual_breach"] = yc_test
    eval_df["pred_prob"] = yc_prob
    eval_df["pred_rem_hrs"] = np.maximum(0.0, yr_pred)

    def _segment_breakdown(col: str) -> list[dict[str, Any]]:
        rows_out = []
        for seg, g in eval_df.groupby(col):
            actual_pct = round(100.0 * float(g["actual_breach"].mean()), 1)
            pred_pct = round(100.0 * float(g["pred_prob"].mean()), 1)
            rows_out.append(
                {
                    "segment": str(seg),
                    "sample_count": int(len(g)),
                    "actual_breach_pct": actual_pct,
                    "predicted_breach_pct": pred_pct,
                    "calibration_gap_pts": round(pred_pct - actual_pct, 1),
                    "avg_pred_remaining_hrs": round(float(g["pred_rem_hrs"].mean()), 1),
                }
            )
        rows_out.sort(key=lambda r: r["actual_breach_pct"], reverse=True)
        return rows_out

    supplier_breakdown = _segment_breakdown("supplier")
    department_breakdown = _segment_breakdown("department")

    # Training distribution baseline for drift monitoring
    training_rows = X.loc[~mask]
    sup_counts = training_rows["supplier"].value_counts(normalize=True).to_dict()
    training_baseline = {
        "mean_po_amount": float(training_rows["po_amount"].mean()),
        "std_po_amount": max(1.0, float(training_rows["po_amount"].std() or 1.0)),
        "rework_prefix_rate": float((training_rows["rework_count"] > 0).mean()),
        "mean_elapsed_hours": float(training_rows["elapsed_hours"].mean()),
        "supplier_shares": {str(k): float(v) for k, v in sup_counts.items()},
        "trained_prefix_count": int(len(training_rows)),
    }

    artifact = {
        "metrics": {**rounded(scores), "trained_at": datetime.now(timezone.utc).isoformat()},
        "prep": prep,
        "reg_model": reg_model,
        "cls_model": cls_model,
        "sla_threshold_hours": sla_threshold_hours,
        "feature_importances": fi_list,
        "validation": validation,
        "cv_stability": cv_stability,
        "supplier_breakdown": supplier_breakdown,
        "department_breakdown": department_breakdown,
        "training_baseline": training_baseline,
    }
    # Requests for predictions and diagnostics can arrive concurrently.
    with NamedTemporaryFile(dir=MODEL_DIR, delete=False) as temp:
        pending = Path(temp.name)
    try:
        joblib.dump(artifact, pending)
        pending.replace(_model_artifact_path(dataset_id))
    finally:
        pending.unlink(missing_ok=True)

    return {
        **rounded(scores),
        "feature_importances": fi_list,
        "validation": validation,
        "cv_stability": cv_stability,
        "supplier_breakdown": supplier_breakdown,
        "department_breakdown": department_breakdown,
    }


def get_model_diagnostics(dataset_id: int, df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> dict[str, Any]:
    path = _model_artifact_path(dataset_id)
    if not path.exists():
        train_models(dataset_id, df, sla_threshold_hours=sla_threshold_hours)
    artifact = joblib.load(path)
    if "metrics" not in artifact or artifact["sla_threshold_hours"] != sla_threshold_hours:
        train_models(dataset_id, df, sla_threshold_hours=sla_threshold_hours)
        artifact = joblib.load(path)

    base = artifact["training_baseline"]
    cur_prefixes = _build_prefix_dataset(df, sla_threshold_hours)
    if cur_prefixes.empty:
        drift = {
            "drift_score": 0.0,
            "status": "stable",
            "retrain_recommended": False,
            "signals": [],
        }
    else:
        po_z = abs(float(cur_prefixes["po_amount"].mean()) - base["mean_po_amount"]) / base["std_po_amount"]
        rework_delta = abs(float((cur_prefixes["rework_count"] > 0).mean()) - base["rework_prefix_rate"])
        cur_sup = cur_prefixes["supplier"].value_counts(normalize=True).to_dict()
        all_sups = set(base["supplier_shares"].keys()) | set(cur_sup.keys())
        sup_l1 = 0.5 * sum(abs(float(cur_sup.get(s, 0.0)) - float(base["supplier_shares"].get(s, 0.0))) for s in all_sups)

        drift_score = round(min(1.0, 0.4 * min(1.0, po_z / 2.0) + 0.35 * min(1.0, rework_delta / 0.15) + 0.25 * sup_l1), 3)
        signals: list[str] = []
        if po_z >= 0.5:
            signals.append(f"PO value shift ({po_z:.2f} sigma)")
        if rework_delta >= 0.05:
            signals.append(f"Rework incidence shift ({rework_delta * 100:.1f} pts)")
        if sup_l1 >= 0.10:
            signals.append(f"Supplier mix shift ({sup_l1 * 100:.1f}% TVD)")
        if not signals:
            signals.append("Incoming log matches training distribution within tolerance.")

        status = "retrain_recommended" if drift_score >= 0.35 else ("moderate_drift" if drift_score >= 0.15 else "stable")
        drift = {
            "drift_score": drift_score,
            "status": status,
            "retrain_recommended": status == "retrain_recommended",
            "signals": signals,
        }

    return {
        "validation": artifact["validation"],
        "cv_stability": artifact["cv_stability"],
        "supplier_breakdown": artifact["supplier_breakdown"],
        "department_breakdown": artifact["department_breakdown"],
        "drift": drift,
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
