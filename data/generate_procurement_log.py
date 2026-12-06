"""
Deterministic synthetic Purchase-to-Pay (P2P) event log generator for ProcessTwin AI.

Generates 1,500 procurement cases across 6 months with 4 injected operational inefficiencies:
1. Approval Bottleneck: Only 2 managers (Manager_01, Manager_02) handle Manager Approval,
   creating a multi-day queue even for low-value requests (< 5,000 MAD, ~45% of volume).
2. Rework Loop (Ping-Pong): ~22% of cases fail Invoice Verification and loop back to
   Issue Purchase Order or Budget Verification (+3.5 days & extra cost).
3. Supplier Variance: Supplier_D and Supplier_F consistently delay Goods Receipt by 4-8 extra days.
4. Maverick / Non-Compliant Path: ~8% of cases skip Budget Verification before Issue Purchase Order.
"""

from __future__ import annotations

import csv
import math
import random
from datetime import datetime, timedelta
from pathlib import Path

SEED = 42
NUM_CASES = 1500
START_DATE = datetime(2026, 1, 1, 8, 0, 0)

DEPARTMENTS = ["IT", "Operations", "Marketing", "Finance"]
DEPT_WEIGHTS = [0.30, 0.38, 0.18, 0.14]

SUPPLIERS = [
    "Supplier_A",
    "Supplier_B",
    "Supplier_C",
    "Supplier_D",
    "Supplier_E",
    "Supplier_F",
]
SUPPLIER_WEIGHTS = [0.20, 0.18, 0.17, 0.16, 0.15, 0.14]
SLOW_SUPPLIERS = {"Supplier_D", "Supplier_F"}

RESOURCES = {
    "Create Purchase Request": ["Requester_01", "Requester_02", "Requester_03", "Requester_04"],
    "Budget Verification": ["Finance_01", "Finance_02", "Finance_03"],
    "Manager Approval": ["Manager_01", "Manager_02"],  # Intentional 2-manager bottleneck
    "Vendor Selection": ["Buyer_01", "Buyer_02", "Buyer_03"],
    "Issue Purchase Order": ["Buyer_01", "Buyer_02", "ERP_Bot"],
    "Goods Receipt": ["Warehouse_01", "Warehouse_02", "Warehouse_03"],
    "Invoice Verification": ["AP_Clerk_01", "AP_Clerk_02", "AP_Clerk_03"],
    "Payment Executed": ["Treasury_01", "ERP_Bot"],
}

ACTIVITY_COST = {
    "Create Purchase Request": 45.0,
    "Budget Verification": 80.0,
    "Manager Approval": 150.0,
    "Vendor Selection": 110.0,
    "Issue Purchase Order": 65.0,
    "Goods Receipt": 90.0,
    "Invoice Verification": 95.0,
    "Payment Executed": 40.0,
}


def sample_po_amount(rng: random.Random) -> float:
    """~45% of requests are low-value (< 5,000 MAD), rest span 5,000 - 85,000 MAD."""
    if rng.random() < 0.45:
        return round(rng.uniform(450.0, 4950.0), 2)
    elif rng.random() < 0.72:
        return round(rng.uniform(5000.0, 22000.0), 2)
    return round(rng.uniform(22000.0, 85000.0), 2)


def lognormal_hours(rng: random.Random, median: float, sigma: float = 0.45) -> float:
    return max(0.25, rng.lognormvariate(math.log(median), sigma))


def generate_dataset(output_path: Path, num_cases: int = NUM_CASES) -> dict:
    rng = random.Random(SEED)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    # Track next-available time for the 2 bottleneck managers to create realistic queueing
    manager_free_at = {
        "Manager_01": START_DATE,
        "Manager_02": START_DATE,
    }

    events: list[dict] = []
    rework_cases = 0
    maverick_cases = 0

    # Generate arrival timestamps across ~180 days (6 months)
    arrival_offsets_hrs = sorted(rng.uniform(0, 180 * 24) for _ in range(num_cases))

    for idx, offset_hrs in enumerate(arrival_offsets_hrs, start=1):
        case_id = f"PO-2026-{idx:04d}"
        department = rng.choices(DEPARTMENTS, weights=DEPT_WEIGHTS, k=1)[0]
        supplier = rng.choices(SUPPLIERS, weights=SUPPLIER_WEIGHTS, k=1)[0]
        po_amount = sample_po_amount(rng)
        priority = "Urgent" if rng.random() < 0.18 else "Standard"

        is_maverick = rng.random() < 0.08
        has_rework = rng.random() < 0.22
        if is_maverick:
            maverick_cases += 1
        if has_rework:
            rework_cases += 1

        t = START_DATE + timedelta(hours=offset_hrs)

        def record(activity: str, ts: datetime, resource: str | None = None, cost_mult: float = 1.0):
            res = resource or rng.choice(RESOURCES[activity])
            events.append(
                {
                    "case_id": case_id,
                    "activity": activity,
                    "timestamp": ts.isoformat(timespec="seconds"),
                    "resource": res,
                    "cost": round(ACTIVITY_COST[activity] * cost_mult, 2),
                    "po_amount": po_amount,
                    "department": department,
                    "supplier": supplier,
                    "priority": priority,
                }
            )

        # 1. Create Purchase Request
        record("Create Purchase Request", t)

        # 2. Budget Verification (skipped by 8% maverick cases)
        if not is_maverick:
            t += timedelta(hours=lognormal_hours(rng, 5.5, 0.4))
            record("Budget Verification", t)

        # 3. Manager Approval — Intentional queue bottleneck on 2 managers
        mgr = min(manager_free_at, key=lambda m: manager_free_at[m])
        queue_ready = max(t + timedelta(hours=lognormal_hours(rng, 2.0, 0.3)), manager_free_at[mgr])
        # High-value or standard cases wait longer; low-value still clogged behind the same 2 managers
        service_hrs = lognormal_hours(rng, 4.8 if po_amount >= 5000 else 3.2, 0.35)
        # Add realistic business-hours / queue pressure
        approval_wait_extra = lognormal_hours(rng, 28.0 if priority == "Standard" else 14.0, 0.5)
        t = queue_ready + timedelta(hours=approval_wait_extra + service_hrs)
        manager_free_at[mgr] = queue_ready + timedelta(hours=service_hrs * 1.15)
        record("Manager Approval", t, resource=mgr)

        # 4. Vendor Selection
        t += timedelta(hours=lognormal_hours(rng, 8.0, 0.45))
        record("Vendor Selection", t)

        # 5. Issue Purchase Order
        t += timedelta(hours=lognormal_hours(rng, 4.0, 0.35))
        record("Issue Purchase Order", t)

        # 6. Goods Receipt (Supplier_D & Supplier_F add 4-8 extra days)
        base_delivery_hrs = lognormal_hours(rng, 36.0, 0.4)
        if supplier in SLOW_SUPPLIERS:
            base_delivery_hrs += rng.uniform(96.0, 192.0)  # +4 to +8 days
        t += timedelta(hours=base_delivery_hrs)
        record("Goods Receipt", t)

        # 7. Invoice Verification
        t += timedelta(hours=lognormal_hours(rng, 9.0, 0.4))
        record("Invoice Verification", t)

        # Rework loop (~22% of cases)
        if has_rework:
            rework_target = "Issue Purchase Order" if rng.random() < 0.68 else "Budget Verification"
            t += timedelta(hours=lognormal_hours(rng, 36.0, 0.4))
            record(rework_target, t, cost_mult=1.25)
            t += timedelta(hours=lognormal_hours(rng, 48.0, 0.35))
            record("Invoice Verification", t, cost_mult=1.15)

        # Maverick audit delay before payment
        if is_maverick:
            t += timedelta(hours=rng.uniform(36.0, 72.0))

        # 8. Payment Executed
        t += timedelta(hours=lognormal_hours(rng, 10.0, 0.35))
        record("Payment Executed", t)

    # Sort chronologically by timestamp for clean event log ordering
    events.sort(key=lambda e: (e["timestamp"], e["case_id"]))

    fieldnames = [
        "case_id",
        "activity",
        "timestamp",
        "resource",
        "cost",
        "po_amount",
        "department",
        "supplier",
        "priority",
    ]
    with output_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(events)

    return {
        "cases": num_cases,
        "events": len(events),
        "rework_rate_pct": round(100.0 * rework_cases / num_cases, 2),
        "maverick_rate_pct": round(100.0 * maverick_cases / num_cases, 2),
        "output_path": str(output_path),
    }


if __name__ == "__main__":
    out = Path(__file__).resolve().parent / "sample_procurement_p2p.csv"
    stats = generate_dataset(out)
    print(f"Generated {stats['cases']} cases ({stats['events']} events) -> {stats['output_path']}")
    print(f"Rework rate: {stats['rework_rate_pct']}% | Maverick rate: {stats['maverick_rate_pct']}%")
