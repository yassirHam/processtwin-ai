# ProcessTwin AI — Measured Engineering Benchmarks

**Dataset:** `data/sample_procurement_p2p.csv` (1,500 purchase orders, 12,520 events, 6-month horizon, 240h / 10-day SLA)  
**Verification Suite:** `backend/tests/test_engines.py` (**6/6 passed**) · `frontend` (`tsc -b && vite build`, 0 errors)

---

## 1. Historical Process Mining & Conformance Baseline (Part 2 — Jalal)

| Metric | Measured Value |
| --- | ---: |
| Total Cases / Events | 1,500 / 12,520 |
| Mean / Median Cycle Time | 187.63 h (7.8d) / 159.90 h |
| SLA Breach Rate (> 240h) | 26.87% |
| Rework Rate (Repeated Steps) | 21.67% (325 cases) |
| Maverick Spend (Skipped Budget Verif.) | 8.13% (122 cases) |
| Total Process Execution Cost | 1,066,093.75 MAD |
| **Token-Replay Conformance Fitness** | **96.54%** |
| Conformant / Non-Conformant Cases | 1,075 (71.67%) / 425 (28.33%) |
| Conformant Happy-Path Mean Cycle | 161.0 h |
| #1 Controllable Bottleneck | **Manager Approval** (100.0/100, 44.96h avg wait, 2 staff) |

### Violation Impact vs. Conformant Happy Path
| Violation Type | Cases | Share | Mean Cycle | Delta vs. Happy Path |
| --- | ---: | ---: | ---: | ---: |
| Invoice / PO Rework Loop | 325 | 21.67% | 266.2 h | **+105.2 h** |
| Skipped Budget Verification (Maverick) | 122 | 8.13% | 234.5 h | **+73.5 h** |

### Supplier Transit Latency Decomposition (`Goods Receipt` Wait)
| Supplier | Cases | Avg Transit | Median Transit | P95 Transit | Mean Cycle | SLA Breach | Status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **Supplier_D** | 222 | **185.31 h** | 189.33 h | 238.58 h | 296.7 h | **82.4%** | Slow |
| **Supplier_F** | 195 | **184.64 h** | 186.27 h | 233.24 h | 295.2 h | **80.5%** | Slow |
| Supplier_A | 299 | 40.03 h | 37.24 h | 67.15 h | 147.2 h | 5.7% | Normal |
| Supplier_E | 217 | 38.66 h | 35.65 h | 72.03 h | 147.6 h | 7.4% | Normal |
| Supplier_B | 306 | 38.10 h | 35.35 h | 65.66 h | 146.8 h | 6.5% | Normal |
| Supplier_C | 261 | 37.95 h | 36.10 h | 63.12 h | 142.0 h | 3.8% | Normal |

---

## 2. Predictive Delay Monitoring — XGBoost + 5-Fold CV (Part 3 — Amine)

| Model | Evaluation Split | Primary Metric | Secondary Metric |
| --- | --- | ---: | ---: |
| `XGBClassifier` (SLA Breach) | 20% Holdout Test | **ROC-AUC = 0.9735** | **F1 = 0.8636** |
| `XGBClassifier` (SLA Breach) | 5-Fold Stratified CV | **0.9663 ± 0.0014** | **0.8639 ± 0.0049** |
| `XGBRegressor` (Remaining Time) | 20% Holdout Test | **MAE = 32.16 h** | **R² = 0.7829** (RMSE 42.63 h) |
| `XGBRegressor` (Remaining Time) | 5-Fold Stratified CV | **33.03 ± 0.17 h** | — |

---

## 3. SimPy Digital Twin — 5-Replication Monte Carlo Scenarios (Part 4 — Amal)

- **Baseline Calibration Accuracy:** **91.3%** (Simulated baseline `203.96 h`, MC range `[201.41 h – 208.76 h]` vs. Historical `187.63 h`)

| Scenario (5 Replications, 400 Cases/Rep) | Sim. Cycle (h) | MC Range [Min – Max] | Cycle Delta | SLA Delta | MC SLA Range | Net Annual ROI (MAD) | Payback |
| --- | ---: | --- | ---: | ---: | --- | ---: | ---: |
| Auto-Approve `< 5,000 MAD` | 181.39 | `[178.27 – 184.63]` | -11.07% | +7.35 pts | `[83.8% – 89.0%]` | +2,438,883 | 0.6 mo |
| Hire `+1 Manager` (2 → 3) | 193.30 | `[190.19 – 196.74]` | -5.23% | +2.25 pts | `[76.5% – 86.0%]` | +958,616 | 1.9 mo |
| **Combined Fix (Auto <5k + 1 Mgr + 60% Rework Cut)** | **165.38** | **`[162.64 – 168.05]`** | **-18.92%** | **+14.50 pts** | **`[92.0% – 94.3%]`** | **+4,034,668** | **0.8 mo** |
| Stress Test (`+60% Demand Surge`, No Fix) | 203.94 | `[198.93 – 208.65]` | -0.01% | +0.20 pts | `[75.0% – 82.0%]` | +2,136 | — |
| **Combined Fix Under `+60% Demand Surge`** | **164.56** | **`[163.52 – 165.86]`** | **-19.32%** | **+15.55 pts** | **`[93.3% – 95.0%]`** | **+4,118,860** | **0.8 mo** |
