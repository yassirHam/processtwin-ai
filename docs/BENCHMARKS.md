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

## 2. Predictive delay monitoring (Amine)

Every snapshot of a purchase order stays in the same partition. The stratified holdout reserves 300 entire orders (2,238 snapshots) and trains on 1,200. Each cross-validation fold fits its own preprocessing. The chronological test trains on 1,134 orders completed before 25 May 2026 at 17:39:20 UTC, excludes 66 orders crossing the cutoff and evaluates 300 later orders.

| Evaluation | ROC-AUC | F1 | MAE (h) | RMSE (h) | R² |
|---|---:|---:|---:|---:|---:|
| Held-out orders | 0.9152 | 0.8043 | 38.41 | 51.25 | 0.6965 |
| Five grouped folds, mean ± SD | 0.9318 ± 0.0150 | 0.8302 ± 0.0243 | 35.39 ± 0.63 | — | — |
| Later orders | 0.9477 | 0.8463 | 35.87 | 47.79 | 0.7436 |

Scores measure prediction quality across snapshots on the synthetic sample. Real supplier and purchasing patterns could differ.

---

## 3. SimPy Digital Twin (Part 4 — Amal)

Five independent replications per scenario use seeds 100–104 and 400 orders each. All changes refer to the unchanged replay at historical demand, including the surge scenarios. Mean cycle time is 203.96 h versus 187.63 h in the synthetic log, giving 91.3% agreement on that metric. The baseline cycle range is 201.41–208.76 h and the approximate 95% confidence interval for the mean is 200.30–207.62 h. The baseline meets 78.55% of deadlines.

| Scenario | Mean cycle (h) | Observed range (h) | 95% CI for mean (h) | Cycle change | SLA change | 95% CI for mean SLA (%) | First-year net value (MAD) | Payback |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Auto-approve below 5,000 MAD | 181.39 | 178.27–184.63 | 178.38–184.40 | -11.07% | +7.35 pts | 83.21–88.59 | +2,438,883 | 0.6 mo |
| Add a third manager | 193.30 | 190.19–196.74 | 189.82–196.78 | -5.23% | +2.25 pts | 76.56–85.04 | +951,827 | 1.9 mo |
| **Combine both with 60% less rework** | **165.38** | 162.64–168.05 | 162.19–168.58 | **-18.92%** | **+14.50 pts** | 91.90–94.20 | **+4,034,668** | 0.8 mo |
| 60% demand surge alone | 243.65 | 222.47–261.99 | 225.61–261.70 | +19.46% | -27.70 pts | 34.89–66.81 | -4,238,158 | — |
| Combined changes under 60% surge | 167.30 | 164.02–170.82 | 164.05–170.54 | -17.97% | +15.20 pts | 92.65–94.85 | +3,821,519 | 0.9 mo |

The two-sided Student t intervals use the replication mean ± 2.776 × sample standard deviation / √5. They measure simulation variability conditional on the model and its inputs. Five runs give limited precision. The demand surge increases arrivals while holding service speed fixed. Approval waits rise from 42.99 h to 82.43 h under the surge and fall to 17.59 h with the combined changes under the same surge.

First-year value holds volume at 197.8 orders/month × 12 and counts signed changes in processing costs and time valued at 45 MAD per order-hour. It subtracts 180,000 MAD per added employee and 120,000 MAD once for automation. Payback estimates months of gross benefits needed to cover the full first-year intervention budget. Finance should validate these assumptions before using the figures for spending decisions.
