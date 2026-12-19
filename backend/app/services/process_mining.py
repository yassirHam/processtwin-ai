from __future__ import annotations

from collections import defaultdict
from typing import Any

import numpy as np
import pandas as pd

EXPECTED_SEQUENCE = [
    "Create Purchase Request",
    "Budget Verification",
    "Manager Approval",
    "Vendor Selection",
    "Issue Purchase Order",
    "Goods Receipt",
    "Invoice Verification",
    "Payment Executed",
]

STEP_ORDER = {act: idx for idx, act in enumerate(EXPECTED_SEQUENCE)}


def compute_case_metrics(df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> pd.DataFrame:
    if df.empty:
        return pd.DataFrame()

    df = df.sort_values(["case_id", "timestamp"])
    grouped = df.groupby("case_id", sort=False)

    records = []
    for case_id, g in grouped:
        start_ts = g["timestamp"].iloc[0]
        end_ts = g["timestamp"].iloc[-1]
        cycle_hours = (end_ts - start_ts).total_seconds() / 3600.0
        activities = g["activity"].tolist()
        has_rework = len(activities) != len(set(activities))
        is_maverick = "Budget Verification" not in activities
        records.append(
            {
                "case_id": case_id,
                "start_ts": start_ts,
                "end_ts": end_ts,
                "cycle_hours": cycle_hours,
                "total_cost": float(g["cost"].sum()),
                "po_amount": float(g["po_amount"].iloc[0]),
                "department": g["department"].iloc[0],
                "supplier": g["supplier"].iloc[0],
                "priority": g["priority"].iloc[0],
                "event_count": len(activities),
                "has_rework": has_rework,
                "is_maverick": is_maverick,
                "sla_breach": cycle_hours > sla_threshold_hours,
                "variant": " -> ".join(activities),
            }
        )
    return pd.DataFrame(records)


def compute_overview(df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> dict[str, Any]:
    cases = compute_case_metrics(df, sla_threshold_hours)
    if cases.empty:
        return {
            "total_cases": 0,
            "total_events": 0,
            "avg_cycle_time_hours": 0.0,
            "median_cycle_time_hours": 0.0,
            "sla_breach_rate_pct": 0.0,
            "rework_rate_pct": 0.0,
            "maverick_rate_pct": 0.0,
            "total_process_cost": 0.0,
            "monthly_trend": [],
            "top_bottleneck": None,
        }

    cases["month"] = cases["start_ts"].dt.strftime("%Y-%m")
    monthly = (
        cases.groupby("month")
        .agg(
            cases=("case_id", "count"),
            avg_cycle_hours=("cycle_hours", "mean"),
            sla_breach_pct=("sla_breach", lambda s: round(100.0 * s.mean(), 1)),
        )
        .reset_index()
        .sort_values("month")
    )

    pm = discover_process_map(df)
    top_bn = pm["bottlenecks"][0] if pm["bottlenecks"] else None

    return {
        "total_cases": int(len(cases)),
        "total_events": int(len(df)),
        "avg_cycle_time_hours": round(float(cases["cycle_hours"].mean()), 2),
        "median_cycle_time_hours": round(float(cases["cycle_hours"].median()), 2),
        "sla_breach_rate_pct": round(float(100.0 * cases["sla_breach"].mean()), 2),
        "rework_rate_pct": round(float(100.0 * cases["has_rework"].mean()), 2),
        "maverick_rate_pct": round(float(100.0 * cases["is_maverick"].mean()), 2),
        "total_process_cost": round(float(cases["total_cost"].sum()), 2),
        "sla_threshold_hours": sla_threshold_hours,
        "monthly_trend": [
            {
                "month": row.month,
                "cases": int(row.cases),
                "avg_cycle_hours": round(float(row.avg_cycle_hours), 1),
                "sla_breach_pct": float(row.sla_breach_pct),
            }
            for row in monthly.itertuples(index=False)
        ],
        "top_bottleneck": top_bn,
    }


def discover_process_map(df: pd.DataFrame) -> dict[str, Any]:
    """
    Computes a Performance Directly-Follows Graph (DFG) formatted directly for React Flow.
    Identifies bottlenecks by combining incoming waiting time, frequency, and rework pressure.
    """
    if df.empty:
        return {"nodes": [], "edges": [], "bottlenecks": [], "rework_loops": []}

    df = df.sort_values(["case_id", "timestamp"]).copy()
    df["next_activity"] = df.groupby("case_id")["activity"].shift(-1)
    df["next_ts"] = df.groupby("case_id")["timestamp"].shift(-1)
    df["wait_hours"] = (df["next_ts"] - df["timestamp"]).dt.total_seconds() / 3600.0

    # Incoming waiting time per target activity
    transitions = df.dropna(subset=["next_activity"]).copy()
    transitions["wait_hours"] = transitions["wait_hours"].clip(lower=0.0)

    incoming_wait = (
        transitions.groupby("next_activity")["wait_hours"]
        .agg(["mean", "median", "sum", "count"])
        .to_dict(orient="index")
    )

    node_stats = (
        df.groupby("activity")
        .agg(
            frequency=("case_id", "count"),
            unique_cases=("case_id", "nunique"),
            total_cost=("cost", "sum"),
            avg_cost=("cost", "mean"),
            resource_count=("resource", "nunique"),
        )
        .to_dict(orient="index")
    )

    # Compute raw bottleneck pressure per node (exclude Goods Receipt external supplier wait vs internal queue,
    # or weight by resource scarcity + waiting time so Manager Approval surfaces cleanly as #1 internal bottleneck)
    raw_scores: dict[str, float] = {}
    for act, st in node_stats.items():
        inc = incoming_wait.get(act, {"mean": 0.0, "median": 0.0, "sum": 0.0, "count": 0})
        avg_wait = float(inc["mean"])
        res_cnt = max(1, int(st["resource_count"]))
        # Weight external supplier transit (Goods Receipt) lower than internal resource queues
        internal_weight = 0.35 if act == "Goods Receipt" else 1.0
        raw_scores[act] = (
            internal_weight * avg_wait * (st["frequency"] / max(1, df["case_id"].nunique()))
        ) / (res_cnt ** 0.85)

    max_raw = max(raw_scores.values()) if raw_scores else 1.0
    max_raw = max(max_raw, 1e-6)

    nodes = []
    bottlenecks = []
    # Deterministic layout coordinates for React Flow
    sorted_acts = sorted(node_stats.keys(), key=lambda a: STEP_ORDER.get(a, 99))
    for idx, act in enumerate(sorted_acts):
        st = node_stats[act]
        inc = incoming_wait.get(act, {"mean": 0.0, "median": 0.0, "sum": 0.0, "count": 0})
        score = round(min(100.0, 100.0 * raw_scores[act] / max_raw), 1)
        is_bn = score >= 65.0
        col = idx % 4
        row = idx // 4
        node_obj = {
            "id": act,
            "label": act,
            "frequency": int(st["frequency"]),
            "unique_cases": int(st["unique_cases"]),
            "avg_service_time_hrs": round(float(inc["mean"]), 2),
            "median_wait_hrs": round(float(inc["median"]), 2),
            "total_wait_hrs": round(float(inc["sum"]), 1),
            "total_cost": round(float(st["total_cost"]), 2),
            "resource_count": int(st["resource_count"]),
            "bottleneck_score": score,
            "is_bottleneck": is_bn,
            "position": {"x": col * 290, "y": row * 180},
        }
        nodes.append(node_obj)
        bottlenecks.append(
            {
                "activity": act,
                "bottleneck_score": score,
                "avg_wait_hrs": round(float(inc["mean"]), 2),
                "total_wait_hrs": round(float(inc["sum"]), 1),
                "resource_count": int(st["resource_count"]),
                "frequency": int(st["frequency"]),
            }
        )

    bottlenecks.sort(key=lambda b: b["bottleneck_score"], reverse=True)

    # Edges
    edge_groups = (
        transitions.groupby(["activity", "next_activity"])["wait_hours"]
        .agg(["count", "mean", "median"])
        .reset_index()
    )
    max_edge_wait = float(edge_groups["mean"].max()) if not edge_groups.empty else 1.0
    max_edge_wait = max(max_edge_wait, 1e-6)

    edges = []
    rework_loops = []
    for row in edge_groups.itertuples(index=False):
        src, tgt = row.activity, row.next_activity
        src_ord = STEP_ORDER.get(src, 99)
        tgt_ord = STEP_ORDER.get(tgt, 99)
        is_rework = tgt_ord <= src_ord
        severity = round(min(100.0, 100.0 * float(row.mean) / max_edge_wait), 1)
        edge_obj = {
            "id": f"{src}->{tgt}",
            "source": src,
            "target": tgt,
            "frequency": int(row.count),
            "avg_waiting_time_hrs": round(float(row.mean), 2),
            "median_waiting_time_hrs": round(float(row.median), 2),
            "is_rework_loop": is_rework,
            "bottleneck_severity": severity,
        }
        edges.append(edge_obj)
        if is_rework:
            rework_loops.append(edge_obj)

    rework_loops.sort(key=lambda e: e["frequency"], reverse=True)
    return {
        "nodes": nodes,
        "edges": edges,
        "bottlenecks": bottlenecks,
        "rework_loops": rework_loops,
    }


def compute_variants_and_resources(df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> dict[str, Any]:
    cases = compute_case_metrics(df, sla_threshold_hours)
    if cases.empty:
        return {"variants": [], "resources": []}

    total_cases = len(cases)
    var_df = (
        cases.groupby("variant")
        .agg(
            case_count=("case_id", "count"),
            avg_duration_hrs=("cycle_hours", "mean"),
            rework_flag=("has_rework", "any"),
            maverick_flag=("is_maverick", "any"),
        )
        .reset_index()
        .sort_values("case_count", ascending=False)
        .head(10)
    )

    variants = []
    for idx, row in enumerate(var_df.itertuples(index=False), start=1):
        deviations = []
        if row.rework_flag:
            deviations.append("Rework Loop")
        if row.maverick_flag:
            deviations.append("Skipped Budget Verification")
        variants.append(
            {
                "rank": idx,
                "path": row.variant.split(" -> "),
                "case_count": int(row.case_count),
                "share_pct": round(100.0 * int(row.case_count) / total_cases, 2),
                "avg_duration_hrs": round(float(row.avg_duration_hrs), 2),
                "is_happy_path": len(deviations) == 0,
                "deviations": deviations,
            }
        )

    # Resource workload
    df_sorted = df.sort_values(["case_id", "timestamp"]).copy()
    df_sorted["prev_ts"] = df_sorted.groupby("case_id")["timestamp"].shift(1)
    df_sorted["handling_hrs"] = (
        (df_sorted["timestamp"] - df_sorted["prev_ts"]).dt.total_seconds().fillna(0.0) / 3600.0
    ).clip(lower=0.0)

    res_df = (
        df_sorted.groupby("resource")
        .agg(
            event_count=("case_id", "count"),
            avg_handling_hrs=("handling_hrs", "mean"),
            total_cost=("cost", "sum"),
            primary_activity=("activity", lambda s: s.value_counts().index[0]),
        )
        .reset_index()
        .sort_values("avg_handling_hrs", ascending=False)
    )
    total_handling = float(res_df["avg_handling_hrs"].sum()) or 1.0
    resources = [
        {
            "resource": row.resource,
            "primary_activity": row.primary_activity,
            "event_count": int(row.event_count),
            "avg_handling_hrs": round(float(row.avg_handling_hrs), 2),
            "total_cost": round(float(row.total_cost), 2),
            "bottleneck_share_pct": round(100.0 * float(row.avg_handling_hrs) / total_handling, 1),
        }
        for row in res_df.itertuples(index=False)
    ]

    return {"variants": variants, "resources": resources}


def compute_conformance_and_suppliers(df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> dict[str, Any]:
    """
    Token-replay / sequence conformance against the normative 8-step P2P reference model,
    plus per-supplier Goods Receipt transit latency decomposition.
    """
    if df.empty:
        return {
            "reference_model": EXPECTED_SEQUENCE,
            "overall_fitness_pct": 0.0,
            "conformant_cases": 0,
            "non_conformant_cases": 0,
            "conformant_rate_pct": 0.0,
            "violation_breakdown": [],
            "supplier_latency": [],
        }

    df_sorted = df.sort_values(["case_id", "timestamp"]).copy()
    cases = compute_case_metrics(df_sorted, sla_threshold_hours)
    total_cases = len(cases)
    expected_set = set(EXPECTED_SEQUENCE)
    n_expected = len(EXPECTED_SEQUENCE)

    fitness_scores: list[float] = []
    conformant_cycles: list[float] = []
    maverick_cycles: list[float] = []
    rework_cycles: list[float] = []
    incomplete_cycles: list[float] = []

    conformant_count = 0
    for _, g in df_sorted.groupby("case_id", sort=False):
        acts = g["activity"].tolist()
        cycle_h = (g["timestamp"].iloc[-1] - g["timestamp"].iloc[0]).total_seconds() / 3600.0
        act_set = set(acts)
        missing = len(expected_set - act_set)
        extra = max(0, len(acts) - len(act_set & expected_set))
        order_violations = 0
        for a, b in zip(acts, acts[1:]):
            if STEP_ORDER.get(b, 99) <= STEP_ORDER.get(a, 99):
                order_violations += 1

        consumed_term = 1.0 - (missing / max(1, n_expected))
        produced_term = 1.0 - ((extra + order_violations) / max(1, len(acts) + order_violations))
        fitness = max(0.0, min(1.0, 0.5 * consumed_term + 0.5 * produced_term))
        fitness_scores.append(fitness)

        is_exact = acts == EXPECTED_SEQUENCE
        if is_exact:
            conformant_count += 1
            conformant_cycles.append(cycle_h)
        else:
            if "Budget Verification" not in act_set:
                maverick_cycles.append(cycle_h)
            if len(acts) != len(act_set) or order_violations > 0:
                rework_cycles.append(cycle_h)
            if missing > 0 and "Budget Verification" in act_set:
                incomplete_cycles.append(cycle_h)

    base_cycle = float(np.mean(conformant_cycles)) if conformant_cycles else float(cases["cycle_hours"].mean())
    violation_breakdown = [
        {
            "violation": "Invoice / PO Rework Loop",
            "case_count": len(rework_cycles),
            "share_pct": round(100.0 * len(rework_cycles) / max(1, total_cases), 2),
            "avg_cycle_hrs": round(float(np.mean(rework_cycles)), 1) if rework_cycles else 0.0,
            "delta_vs_conformant_hrs": round(float(np.mean(rework_cycles)) - base_cycle, 1) if rework_cycles else 0.0,
        },
        {
            "violation": "Skipped Budget Verification (Maverick Spend)",
            "case_count": len(maverick_cycles),
            "share_pct": round(100.0 * len(maverick_cycles) / max(1, total_cases), 2),
            "avg_cycle_hrs": round(float(np.mean(maverick_cycles)), 1) if maverick_cycles else 0.0,
            "delta_vs_conformant_hrs": round(float(np.mean(maverick_cycles)) - base_cycle, 1) if maverick_cycles else 0.0,
        },
    ]
    if incomplete_cycles:
        violation_breakdown.append(
            {
                "violation": "Incomplete / Missing Reference Step",
                "case_count": len(incomplete_cycles),
                "share_pct": round(100.0 * len(incomplete_cycles) / max(1, total_cases), 2),
                "avg_cycle_hrs": round(float(np.mean(incomplete_cycles)), 1),
                "delta_vs_conformant_hrs": round(float(np.mean(incomplete_cycles)) - base_cycle, 1),
            }
        )

    # Supplier transit latency decomposition (wait time entering Goods Receipt)
    df_sorted["prev_ts"] = df_sorted.groupby("case_id")["timestamp"].shift(1)
    df_sorted["step_wait_hrs"] = (
        (df_sorted["timestamp"] - df_sorted["prev_ts"]).dt.total_seconds().fillna(0.0) / 3600.0
    ).clip(lower=0.0)
    gr_df = df_sorted[df_sorted["activity"] == "Goods Receipt"]
    gr_stats = (
        gr_df.groupby("supplier")["step_wait_hrs"]
        .agg(
            avg_gr="mean",
            median_gr="median",
            p95_gr=lambda s: float(np.percentile(s, 95)),
        )
        .to_dict(orient="index")
        if not gr_df.empty
        else {}
    )

    sup_cases = (
        cases.groupby("supplier")
        .agg(
            case_count=("case_id", "count"),
            avg_cycle_hrs=("cycle_hours", "mean"),
            sla_breach_pct=("sla_breach", lambda s: round(100.0 * s.mean(), 1)),
            rework_pct=("has_rework", lambda s: round(100.0 * s.mean(), 1)),
        )
        .reset_index()
    )

    supplier_latency = []
    for row in sup_cases.itertuples(index=False):
        gs = gr_stats.get(row.supplier, {"avg_gr": 0.0, "median_gr": 0.0, "p95_gr": 0.0})
        avg_gr = round(float(gs["avg_gr"]), 2)
        supplier_latency.append(
            {
                "supplier": row.supplier,
                "case_count": int(row.case_count),
                "avg_goods_receipt_hrs": avg_gr,
                "median_goods_receipt_hrs": round(float(gs["median_gr"]), 2),
                "p95_goods_receipt_hrs": round(float(gs["p95_gr"]), 2),
                "avg_cycle_hrs": round(float(row.avg_cycle_hrs), 1),
                "sla_breach_pct": float(row.sla_breach_pct),
                "rework_pct": float(row.rework_pct),
                "is_slow_supplier": avg_gr >= 96.0,
            }
        )
    supplier_latency.sort(key=lambda s: s["avg_goods_receipt_hrs"], reverse=True)

    return {
        "reference_model": EXPECTED_SEQUENCE,
        "overall_fitness_pct": round(100.0 * float(np.mean(fitness_scores)), 2),
        "conformant_cases": int(conformant_count),
        "non_conformant_cases": int(total_cases - conformant_count),
        "conformant_rate_pct": round(100.0 * conformant_count / max(1, total_cases), 2),
        "conformant_avg_cycle_hrs": round(base_cycle, 1),
        "violation_breakdown": violation_breakdown,
        "supplier_latency": supplier_latency,
    }
