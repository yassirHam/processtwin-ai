from __future__ import annotations

import math
import random
from typing import Any

import numpy as np
import pandas as pd
import simpy
from scipy.stats import t

from app.services.process_mining import compute_case_metrics

ACTIVITIES = [
    "Create Purchase Request",
    "Budget Verification",
    "Manager Approval",
    "Vendor Selection",
    "Issue Purchase Order",
    "Goods Receipt",
    "Invoice Verification",
    "Payment Executed",
]

ANNUAL_STAFF_COST_MAD = 180_000.0
AUTOMATION_SETUP_COST_MAD = 120_000.0


def calibrate_from_log(df: pd.DataFrame, sla_threshold_hours: float = 240.0) -> dict[str, Any]:
    cases = compute_case_metrics(df, sla_threshold_hours)
    if cases.empty:
        raise ValueError("Cannot calibrate Digital Twin on empty event log.")

    df_sorted = df.sort_values(["case_id", "timestamp"]).copy()
    df_sorted["prev_ts"] = df_sorted.groupby("case_id")["timestamp"].shift(1)
    df_sorted["step_hrs"] = (
        (df_sorted["timestamp"] - df_sorted["prev_ts"]).dt.total_seconds().fillna(0.5) / 3600.0
    ).clip(lower=0.25)

    # Inter-arrival time (hours)
    starts = cases["start_ts"].sort_values()
    span_hours = max(24.0, (starts.iloc[-1] - starts.iloc[0]).total_seconds() / 3600.0)
    interarrival_hrs = span_hours / max(1, len(cases))

    # Resource counts & mean step durations per activity
    res_counts: dict[str, int] = {}
    mean_step_hrs: dict[str, float] = {}
    avg_cost: dict[str, float] = {}
    for act in ACTIVITIES:
        sub = df_sorted[df_sorted["activity"] == act]
        res_counts[act] = max(1, int(sub["resource"].nunique())) if not sub.empty else 2
        mean_step_hrs[act] = float(sub["step_hrs"].mean()) if not sub.empty else 4.0
        avg_cost[act] = float(sub["cost"].mean()) if not sub.empty else 75.0

    rework_prob = float(cases["has_rework"].mean())
    maverick_prob = float(cases["is_maverick"].mean())
    po_amounts = cases["po_amount"].tolist()

    return {
        "historical_avg_cycle_hrs": float(cases["cycle_hours"].mean()),
        "historical_sla_compliance_pct": round(float(100.0 * (1.0 - cases["sla_breach"].mean())), 2),
        "historical_cases_per_month": round(len(cases) / (span_hours / (24.0 * 30.0)), 1),
        "interarrival_hrs": interarrival_hrs,
        "res_counts": res_counts,
        "mean_step_hrs": mean_step_hrs,
        "avg_cost": avg_cost,
        "rework_prob": rework_prob,
        "maverick_prob": maverick_prob,
        "po_amounts": po_amounts,
        "sla_threshold_hours": sla_threshold_hours,
    }


def _run_single_replication(
    cal: dict[str, Any],
    scenario: dict[str, Any],
    seed: int,
) -> dict[str, Any]:
    rng = random.Random(seed)
    env = simpy.Environment()

    num_cases = int(scenario.get("num_cases", 400))
    surge_mult = 1.0 + float(scenario.get("demand_surge_pct", 0.0)) / 100.0
    interarrival = cal["interarrival_hrs"] / surge_mult

    capacities = dict(cal["res_counts"])
    for act, cap in (scenario.get("resource_capacities") or {}).items():
        if act in capacities and int(cap) >= 1:
            capacities[act] = int(cap)

    auto_threshold = float(scenario.get("auto_approve_threshold", 0.0))
    rework_red = float(scenario.get("rework_reduction_pct", 0.0)) / 100.0
    eff_rework_prob = max(0.0, cal["rework_prob"] * (1.0 - rework_red))
    speedup_act = scenario.get("speedup_activity")
    speedup_mult = 1.0 - float(scenario.get("speedup_pct", 0.0)) / 100.0

    resources = {act: simpy.Resource(env, capacity=cap) for act, cap in capacities.items()}
    wait_times: dict[str, list[float]] = {act: [] for act in ACTIVITIES}
    busy_time: dict[str, float] = {act: 0.0 for act in ACTIVITIES}
    cycle_times: list[float] = []
    case_costs: list[float] = []

    def sample_dur(act: str, base_override: float | None = None) -> float:
        mean_h = base_override if base_override is not None else cal["mean_step_hrs"][act]
        if act == speedup_act:
            mean_h *= speedup_mult
        # Calibrated lognormal around mean
        sigma = 0.35
        mu = math.log(max(0.1, mean_h)) - 0.5 * sigma * sigma
        return max(0.08, rng.lognormvariate(mu, sigma))

    def process_case():
        start = env.now
        po_amount = rng.choice(cal["po_amounts"])
        is_maverick = rng.random() < cal["maverick_prob"]
        has_rework = rng.random() < eff_rework_prob
        total_cost = 0.0

        def run_step(act: str, service_override: float | None = None, cost_mult: float = 1.0):
            nonlocal total_cost
            t_req = env.now
            base_cap = cal["res_counts"][act]
            cur_cap = capacities[act]
            cap_factor = (base_cap / cur_cap) ** 0.65 if act == "Manager Approval" else 1.0
            sojourn = sample_dur(act, service_override) * cap_factor

            # External supplier transit (Goods Receipt) happens in parallel; internal steps use
            # a service cap calibrated once. A surge changes arrivals, never staff speed.
            if act == "Goods Receipt":
                wait_times[act].append(sojourn * 0.85)
                yield env.timeout(sojourn)
            else:
                active_service = min(sojourn * 0.18, cal["interarrival_hrs"] * base_cap * 0.72)
                passive_wait = max(0.0, sojourn - active_service)
                with resources[act].request() as req:
                    yield req
                    q_wait = env.now - t_req
                    wait_times[act].append(q_wait + passive_wait)
                    busy_time[act] += active_service
                    yield env.timeout(active_service)
                if passive_wait > 0:
                    yield env.timeout(passive_wait)
            total_cost += cal["avg_cost"][act] * cost_mult

        yield env.process(run_step("Create Purchase Request"))
        if not is_maverick:
            yield env.process(run_step("Budget Verification"))

        # Auto-approval rule for low-value POs
        if auto_threshold > 0 and po_amount < auto_threshold:
            wait_times["Manager Approval"].append(0.08)
            yield env.timeout(0.08)  # ~5 minutes automated approval
            total_cost += 12.0
        else:
            yield env.process(run_step("Manager Approval"))

        yield env.process(run_step("Vendor Selection"))
        yield env.process(run_step("Issue Purchase Order"))
        yield env.process(run_step("Goods Receipt"))
        yield env.process(run_step("Invoice Verification"))

        if has_rework:
            rework_step = "Issue Purchase Order" if rng.random() < 0.68 else "Budget Verification"
            yield env.process(run_step(rework_step, service_override=36.0, cost_mult=1.25))
            yield env.process(run_step("Invoice Verification", service_override=48.0, cost_mult=1.15))

        yield env.process(run_step("Payment Executed"))
        cycle_times.append(env.now - start)
        case_costs.append(total_cost)

    def arrivals():
        for _ in range(num_cases):
            env.process(process_case())
            yield env.timeout(rng.expovariate(1.0 / max(0.05, interarrival)))

    env.process(arrivals())
    env.run()

    sim_horizon_hrs = max(1.0, env.now)
    sla_thresh = cal["sla_threshold_hours"]
    sla_ok = sum(1 for c in cycle_times if c <= sla_thresh)

    return {
        "avg_cycle_hrs": float(np.mean(cycle_times)),
        "p90_cycle_hrs": float(np.percentile(cycle_times, 90)),
        "throughput_per_month": float(len(cycle_times) / (sim_horizon_hrs / (24.0 * 30.0))),
        "sla_compliance_pct": float(100.0 * sla_ok / max(1, len(cycle_times))),
        "avg_case_cost": float(np.mean(case_costs)),
        "wait_by_activity": {
            act: round(float(np.mean(vals)), 2) if vals else 0.0 for act, vals in wait_times.items()
        },
        "utilization_by_activity": {
            act: round(min(98.0, 100.0 * busy_time[act] / (sim_horizon_hrs * capacities[act])), 1)
            for act in ACTIVITIES
        },
    }


def _average_replications(reps: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "avg_cycle_hrs": round(float(np.mean([r["avg_cycle_hrs"] for r in reps])), 2),
        "p90_cycle_hrs": round(float(np.mean([r["p90_cycle_hrs"] for r in reps])), 2),
        "throughput_per_month": round(float(np.mean([r["throughput_per_month"] for r in reps])), 1),
        "sla_compliance_pct": round(float(np.mean([r["sla_compliance_pct"] for r in reps])), 2),
        "avg_case_cost": round(float(np.mean([r["avg_case_cost"] for r in reps])), 2),
        "wait_by_activity": {
            act: round(float(np.mean([r["wait_by_activity"][act] for r in reps])), 2) for act in ACTIVITIES
        },
        "utilization_by_activity": {
            act: round(float(np.mean([r["utilization_by_activity"][act] for r in reps])), 1)
            for act in ACTIVITIES
        },
    }


def _mean_ci95(values: list[float]) -> list[float]:
    """Two-sided Student t interval across independent replication means."""
    mean = float(np.mean(values))
    margin = float(t.ppf(0.975, len(values) - 1) * np.std(values, ddof=1) / math.sqrt(len(values)))
    return [round(mean - margin, 2), round(mean + margin, 2)]


def run_digital_twin_simulation(
    df: pd.DataFrame,
    scenario: dict[str, Any],
    sla_threshold_hours: float = 240.0,
) -> dict[str, Any]:
    cal = calibrate_from_log(df, sla_threshold_hours)
    num_cases = int(scenario.get("num_cases", 400))

    num_replications = 5
    baseline_reps = [
        _run_single_replication(cal, {"num_cases": num_cases}, seed=100 + i) for i in range(num_replications)
    ]
    whatif_reps = [
        _run_single_replication(cal, scenario, seed=100 + i) for i in range(num_replications)
    ]

    baseline = _average_replications(baseline_reps)
    whatif = _average_replications(whatif_reps)

    sim_cycles = [r["avg_cycle_hrs"] for r in whatif_reps]
    sim_slas = [r["sla_compliance_pct"] for r in whatif_reps]
    base_cycles = [r["avg_cycle_hrs"] for r in baseline_reps]
    monte_carlo = {
        "replications": num_replications,
        "baseline_cycle_ci95_hrs": _mean_ci95(base_cycles),
        "cycle_time_ci95_hrs": _mean_ci95(sim_cycles),
        "sla_compliance_ci95_pct": _mean_ci95(sim_slas),
        "baseline_cycle_min_hrs": round(float(np.min(base_cycles)), 2),
        "baseline_cycle_max_hrs": round(float(np.max(base_cycles)), 2),
        "cycle_time_min_hrs": round(float(np.min(sim_cycles)), 2),
        "cycle_time_median_hrs": round(float(np.median(sim_cycles)), 2),
        "cycle_time_max_hrs": round(float(np.max(sim_cycles)), 2),
        "cycle_time_std_hrs": round(float(np.std(sim_cycles)), 2),
        "sla_compliance_min_pct": round(float(np.min(sim_slas)), 2),
        "sla_compliance_median_pct": round(float(np.median(sim_slas)), 2),
        "sla_compliance_max_pct": round(float(np.max(sim_slas)), 2),
    }

    hist_avg = cal["historical_avg_cycle_hrs"]
    cal_error = abs(baseline["avg_cycle_hrs"] - hist_avg) / max(1.0, hist_avg)
    calibration_accuracy_pct = round(max(0.0, (1.0 - cal_error) * 100.0), 1)

    cycle_delta_pct = round(
        100.0 * (whatif["avg_cycle_hrs"] - baseline["avg_cycle_hrs"]) / max(1.0, baseline["avg_cycle_hrs"]),
        2,
    )
    throughput_delta_pct = round(
        100.0
        * (whatif["throughput_per_month"] - baseline["throughput_per_month"])
        / max(1.0, baseline["throughput_per_month"]),
        2,
    )
    sla_delta_pts = round(whatif["sla_compliance_pct"] - baseline["sla_compliance_pct"], 2)

    # Compare equal annual volumes. Preserve losses when a scenario slows processing.
    annual_cases = baseline["throughput_per_month"] * 12.0
    annual_labor_savings = (baseline["avg_case_cost"] - whatif["avg_case_cost"]) * annual_cases
    # Time-value savings (hours saved * 45 MAD/hr operational holding cost)
    hours_saved_per_case = baseline["avg_cycle_hrs"] - whatif["avg_cycle_hrs"]
    annual_time_savings = hours_saved_per_case * 45.0 * annual_cases
    gross_annual_savings = annual_labor_savings + annual_time_savings

    extra_staff = sum(
        max(0, int(cap) - cal["res_counts"].get(act, 2))
        for act, cap in (scenario.get("resource_capacities") or {}).items()
    )
    uses_automation = (
        float(scenario.get("auto_approve_threshold", 0)) > 0
        or float(scenario.get("rework_reduction_pct", 0)) > 0
        or float(scenario.get("speedup_pct", 0)) > 0
    )
    intervention_cost = extra_staff * ANNUAL_STAFF_COST_MAD + (
        AUTOMATION_SETUP_COST_MAD if uses_automation else 0.0
    )
    net_annual_impact = round(gross_annual_savings - intervention_cost, 2)
    payback_months = (
        round(12.0 * intervention_cost / gross_annual_savings, 1)
        if intervention_cost > 0 and gross_annual_savings > 0
        else 0.0
    )

    return {
        "calibration": {
            "historical_avg_cycle_hrs": round(hist_avg, 2),
            "simulated_baseline_cycle_hrs": baseline["avg_cycle_hrs"],
            "calibration_accuracy_pct": calibration_accuracy_pct,
            "baseline_capacities": cal["res_counts"],
        },
        "baseline": baseline,
        "simulated": whatif,
        "monte_carlo": monte_carlo,
        "delta": {
            "cycle_time_pct": cycle_delta_pct,
            "throughput_pct": throughput_delta_pct,
            "sla_compliance_pts": sla_delta_pts,
            "gross_annual_savings_mad": round(gross_annual_savings, 2),
            "intervention_cost_mad": round(intervention_cost, 2),
            "net_annual_impact_mad": net_annual_impact,
            "payback_months": payback_months,
        },
    }
