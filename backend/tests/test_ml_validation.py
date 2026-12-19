from pathlib import Path
import sys

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services import ml_predictor as ml


def test_order_splits_keep_cases_separate_and_purge_open_orders():
    starts = pd.date_range("2026-01-01", periods=50, tz="UTC")
    orders = pd.DataFrame({
        "start": starts,
        "end": starts + pd.Timedelta(days=3),
        "sla_breach": [0, 1] * 25,
    }, index=[f"order-{i}" for i in range(len(starts))])
    train, test, folds, earlier, later, cutoff = ml._order_splits(orders)
    assert len(folds) == 5
    for a, b in [(train, test), *folds]:
        assert set(a).isdisjoint(b)
        assert set(a).union(b) == set(orders.index)
    assert len(earlier) == 37
    assert len(later) == 10
    assert orders.loc[earlier, "end"].max() < cutoff == orders.loc[later, "start"].min()


def test_model_diagnostics_and_metrics_use_current_split(tmp_path, monkeypatch):
    monkeypatch.setattr(ml, "MODEL_DIR", tmp_path)
    log = pd.read_csv(Path(__file__).resolve().parents[2] / "data/sample_procurement_p2p.csv")
    log["timestamp"] = pd.to_datetime(log["timestamp"], utc=True)
    results = ml.train_models(1, log)
    assert ml.model_is_current(1, 240)
    assert not ml.model_is_current(1, 120)
    assert ml.get_model_metrics(1)["roc_auc"] == results["roc_auc"]
    validation = ml.get_model_diagnostics(1, log)["validation"]
    assert validation == results["validation"]
    assert validation["train_orders"] == 1200
    assert validation["test_orders"] == 300
    temporal = validation["chronological"]
    assert temporal["train_orders"] + temporal["purged_orders"] + temporal["test_orders"] == 1500
    assert temporal["roc_auc"] > 0.75
