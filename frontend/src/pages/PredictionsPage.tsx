import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { api, PredictionsResponse } from "../api/client";
import { useDataset } from "../context/DatasetContext";

export const PredictionsPage: React.FC = () => {
  const { activeDataset } = useDataset();
  if (!activeDataset) {
    return (
      <div className="empty-sheet">
        <h1 className="page-title" style={{ marginBottom: 8 }}>Predictions</h1>
        <p className="page-desc">Load an event log to estimate remaining time and the risk of missing a deadline.</p>
      </div>
    );
  }
  return <Predictions key={activeDataset.id} datasetId={activeDataset.id} />;
};

const views = ["Order risk", "Score an order", "Model performance"] as const;
const pageSize = 8;

function Predictions({ datasetId }: { datasetId: number }) {
  const [view, setView] = useState<(typeof views)[number]>("Order risk");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [scoring, setScoring] = useState(false);
  const [data, setData] = useState<PredictionsResponse | null>(null);
  const [riskFilter, setRiskFilter] = useState<"ALL" | "High" | "Medium" | "Low">("ALL");
  const [training, setTraining] = useState(false);

  const [caseInput, setCaseInput] = useState({
    current_activity: "Manager Approval",
    elapsed_hours: 48,
    step_count: 3,
    rework_count: 0,
    po_amount: 24000,
    department: "Operations",
    supplier: "Supplier_D",
    priority: "Standard",
  });
  const [caseResult, setCaseResult] = useState<any>(null);

  const fetchPredictions = async () => {
    setError("");
    try {
      setData(await api.getPredictions(datasetId));
      setPage(0);
      setExpanded(null);
    } catch {
      setError("Could not load predictions. Check the event log and try again.");
    }
  };

  useEffect(() => {
    void fetchPredictions();
  }, [datasetId]);

  const handleRetrain = async () => {
    setTraining(true);
    setError("");
    try {
      await api.trainModels(datasetId);
      setCaseResult(null);
      await fetchPredictions();
    } catch {
      setError("Training failed. The previous predictions are still shown.");
    } finally {
      setTraining(false);
    }
  };

  const handleScoreCase = async () => {
    setError("");
    setScoring(true);
    setCaseResult(null);
    try {
      setCaseResult(await api.predictCase(datasetId, caseInput));
    } catch {
      setError("Could not score this order. Check the entered values and try again.");
    } finally {
      setScoring(false);
    }
  };

  if (!data && error) {
    return <section className="sheet" role="alert">
      <p style={{ marginBottom: 14 }}>{error}</p>
      <button className="btn" onClick={fetchPredictions}>Retry</button>
    </section>;
  }

  if (!data) {
    return (
      <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontSize: 13, color: "var(--ink-2)" }}>Training &amp; scoring XGBoost models...</span>
        <div className="progress-line" />
      </div>
    );
  }

  const filteredCases =
    riskFilter === "ALL" ? data.cases : data.cases.filter((c) => c.risk_tier === riskFilter);

  const first = page * pageSize;
  const visible = filteredCases.slice(first, first + pageSize);
  const highRisk = data.cases.filter(c => c.risk_tier === "High").length;

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Predictions</h1>
          <p className="page-desc">
            {view === "Order risk" && `${highRisk} of ${data.cases.length} orders show a high risk of missing the deadline.`}
            {view === "Score an order" && "Estimate time to payment and deadline risk for one purchase order."}
            {view === "Model performance" && "Compare the XGBoost models’ validation scores and check for drift."}
          </p>
        </div>
        <div className="segmented" role="group" aria-label="Prediction view">
          {views.map(item => (
            <button className={`segmented__btn ${item === view ? "is-active" : ""}`}
              key={item} aria-pressed={view === item} onClick={() => { setView(item); setError(""); }}>
              {item}
            </button>
          ))}
        </div>
      </header>
      {error && <p role="alert" style={{ color: "var(--crimson)" }}>{error}</p>}

      {view === "Model performance" && <>
      <section className="kpi-strip kpi-strip--4">
        <div className="kpi-item">
          <div className="kpi-item__label">Classifier ROC-AUC</div>
          <div className="kpi-item__value" style={{ color: "var(--teal)" }}>
            {data.metrics.roc_auc.toFixed(3)}
          </div>
          <div className="kpi-item__sub">F1 score {data.metrics.f1_score.toFixed(3)}</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">Remaining time MAE</div>
          <div className="kpi-item__value">{data.metrics.mae_hours.toFixed(1)}h</div>
          <div className="kpi-item__sub">RMSE {data.metrics.rmse_hours.toFixed(1)}h</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">R² score</div>
          <div className="kpi-item__value">{data.metrics.r2_score.toFixed(3)}</div>
          <div className="kpi-item__sub">{data.diagnostics?.validation ? data.diagnostics.validation.test_orders + " held-out orders" : "Holdout validation"}</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">High-risk active POs</div>
          <div className="kpi-item__value" style={{ color: "var(--crimson)" }}>
            {data.cases.filter((c) => c.risk_tier === "High").length}
          </div>
          <div className="kpi-item__sub">of {data.cases.length} monitored</div>
        </div>
      </section>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ color: "var(--ink-2)" }}>Last trained {new Date(data.metrics.trained_at).toLocaleString()}</span>
        <button className="btn" onClick={handleRetrain} disabled={training || scoring}>
          <RefreshCw size={14} /> {training ? "Retraining…" : "Retrain models"}
        </button>
      </div>

      {data.diagnostics && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 535px), 1fr))", gap: 20, alignItems: "start" }}>
          <section className="sheet" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="sheet__head" style={{ marginBottom: 0 }}>
              <h2 className="sheet-title">Cross-validation and drift</h2>
              <span
                className={`badge mono ${
                  data.diagnostics.drift.status === "stable"
                    ? "badge--teal"
                    : data.diagnostics.drift.status === "moderate_drift"
                      ? "badge--amber"
                      : "badge--crimson"
                }`}
              >
                Drift: {data.diagnostics.drift.status.replace("_", " ")} ({data.diagnostics.drift.drift_score})
              </span>
            </div>

            {data.diagnostics.cv_stability.folds > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              <div style={{ padding: 12, borderRadius: 6, background: "var(--bg-well)", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{data.diagnostics.cv_stability.folds}-fold ROC-AUC</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 600, color: "var(--teal)" }}>
                  {data.diagnostics.cv_stability.roc_auc_mean.toFixed(4)}
                </div>
                <div className="mono" style={{ fontSize: 11, color: "var(--ink-2)" }}>
                  ± {data.diagnostics.cv_stability.roc_auc_std.toFixed(4)}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 6, background: "var(--bg-well)", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{data.diagnostics.cv_stability.folds}-fold F1</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 600 }}>
                  {data.diagnostics.cv_stability.f1_mean.toFixed(4)}
                </div>
                <div className="mono" style={{ fontSize: 11, color: "var(--ink-2)" }}>
                  ± {data.diagnostics.cv_stability.f1_std.toFixed(4)}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 6, background: "var(--bg-well)", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{data.diagnostics.cv_stability.folds}-fold MAE</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 600 }}>
                  {data.diagnostics.cv_stability.mae_mean.toFixed(1)}h
                </div>
                <div className="mono" style={{ fontSize: 11, color: "var(--ink-2)" }}>
                  ± {data.diagnostics.cv_stability.mae_std.toFixed(1)}h
                </div>
              </div>
            </div>

            ) : <p>Too few orders per class for five-fold validation.</p>}
            {data.diagnostics.validation && (
              <div style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ink-2)" }}>
                <strong>Validation by order</strong>
                <p>All snapshots from each order stay together. The holdout uses {data.diagnostics.validation.train_orders} training orders and {data.diagnostics.validation.test_orders} test orders.</p>
                {data.diagnostics.validation.chronological ? (
                  <p>On {data.diagnostics.validation.chronological.test_orders} later orders, ROC-AUC was {data.diagnostics.validation.chronological.roc_auc.toFixed(4)} and mean absolute error was {data.diagnostics.validation.chronological.mae_hours.toFixed(2)} hours. We excluded {data.diagnostics.validation.chronological.purged_orders} orders crossing the cutoff.</p>
                ) : <p>Insufficient data for a separate chronological test.</p>}
              </div>
            )}
            <div style={{ fontSize: 12.5, color: "var(--ink-2)", lineHeight: 1.55 }}>
              {data.diagnostics.drift.signals.map((sig, i) => (
                <div key={i}>• {sig}</div>
              ))}
            </div>
          </section>

          <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
            <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
              <h2 className="sheet-title">Supplier calibration breakdown</h2>
              <span className="badge mono">Holdout actual vs predicted</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Prefixes</th>
                    <th>Actual breach</th>
                    <th>Predicted</th>
                    <th>Cal. gap</th>
                  </tr>
                </thead>
                <tbody>
                  {data.diagnostics.supplier_breakdown.map((s) => (
                    <tr key={s.segment}>
                      <td className="mono" style={{ fontWeight: 500 }}>{s.segment}</td>
                      <td className="mono">{s.sample_count}</td>
                      <td className="mono">{s.actual_breach_pct}%</td>
                      <td className="mono">{s.predicted_breach_pct}%</td>
                      <td className="mono" style={{ color: Math.abs(s.calibration_gap_pts) <= 4 ? "var(--teal)" : "var(--amber)" }}>
                        {s.calibration_gap_pts > 0 ? "+" : ""}{s.calibration_gap_pts} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      </>}

      {view === "Score an order" && (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        <section className="sheet">
          <div className="sheet__head">
            <h2 className="sheet-title">Order details</h2>
            <span className="badge badge--accent">Live inference</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, marginBottom: 14 }}>
            <label style={{ display: "grid", gap: 5, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Current step</span>
              <select
                style={{ minWidth: 0, width: "100%" }} className="control"
                disabled={scoring}
                value={caseInput.current_activity}
                onChange={(e) => { setCaseResult(null); setCaseInput({ ...caseInput, current_activity: e.target.value }); }}
              >
                <option>Budget Verification</option>
                <option>Manager Approval</option>
                <option>Vendor Selection</option>
                <option>Issue Purchase Order</option>
                <option>Goods Receipt</option>
                <option>Invoice Verification</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: 5, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Supplier</span>
              <select
                style={{ minWidth: 0, width: "100%" }} className="control"
                disabled={scoring}
                value={caseInput.supplier}
                onChange={(e) => { setCaseResult(null); setCaseInput({ ...caseInput, supplier: e.target.value }); }}
              >
                {["Supplier_A", "Supplier_B", "Supplier_C", "Supplier_D", "Supplier_E", "Supplier_F"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  )
                )}
              </select>
            </label>
            <label style={{ display: "grid", gap: 5, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>PO amount (MAD)</span>
              <input
                type="number"
                style={{ minWidth: 0, width: "100%" }} className="control mono"
                disabled={scoring}
                value={caseInput.po_amount}
                onChange={(e) => { setCaseResult(null); setCaseInput({ ...caseInput, po_amount: Number(e.target.value) }); }}
              />
            </label>
            <label style={{ display: "grid", gap: 5, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Elapsed hours</span>
              <input
                type="number"
                style={{ minWidth: 0, width: "100%" }} className="control mono"
                disabled={scoring}
                value={caseInput.elapsed_hours}
                onChange={(e) => { setCaseResult(null); setCaseInput({ ...caseInput, elapsed_hours: Number(e.target.value) }); }}
              />
            </label>
          </div>

          <button className="btn btn--primary" style={{ width: "100%" }} onClick={handleScoreCase} disabled={scoring || training}>
            {scoring ? "Scoring…" : "Score purchase order"}
          </button>

          {caseResult && (
            <div
              style={{
                marginTop: 14,
                padding: 14,
                background: "var(--bg-well)",
                borderRadius: 6,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div style={{ fontSize: 12, color: "var(--ink-2)" }}>Predicted remaining</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 600 }}>
                  {caseResult.predicted_remaining_hrs}h
                </div>
              </div>
              <span
                className={`badge ${
                  caseResult.risk_tier === "High"
                    ? "badge--crimson"
                    : caseResult.risk_tier === "Medium"
                      ? "badge--amber"
                      : "badge--teal"
                }`}
              >
                {caseResult.risk_tier} risk · {(caseResult.breach_prob * 100).toFixed(0)}%
              </span>
            </div>
          )}
        </section>
        <section className="sheet">
          <div className="sheet__head">
            <h2 className="sheet-title">Top delay drivers</h2>
            <span className="badge mono">XGBoost gain</span>
          </div>
          <div style={{ width: "100%", height: 265 }}>
            <ResponsiveContainer>
              <BarChart data={data.feature_importances.slice(0, 8)} layout="vertical" margin={{ left: 20, right: 16 }}>
                <CartesianGrid stroke="#ECEAE3" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#7A7870"
                  tick={{ fill: "#7A7870", fontSize: 11, fontFamily: "JetBrains Mono" }}
                />
                <YAxis
                  type="category"
                  dataKey="feature"
                  stroke="#52514C"
                  width={150}
                  tick={{ fill: "#52514C", fontSize: 11, fontFamily: "JetBrains Mono" }}
                />
                <Tooltip
                  contentStyle={{
                    background: "#FFFFFF",
                    border: "1px solid #CCC9BE",
                    borderRadius: 6,
                    fontFamily: "JetBrains Mono",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="importance" fill="#1D4ED8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

      </div>

      )}

      {view === "Order risk" && (
      <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
        <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
          <h2 className="sheet-title">Purchase orders by risk</h2>
          <div className="segmented">
            {(["ALL", "High", "Medium", "Low"] as const).map((tier) => (
              <button
                key={tier}
                className={`segmented__btn ${riskFilter === tier ? "is-active" : ""}`}
                aria-pressed={riskFilter === tier}
                onClick={() => { setRiskFilter(tier); setPage(0); setExpanded(null); }}
              >
                {tier === "ALL" ? "All" : tier} · {tier === "ALL" ? data.cases.length : data.cases.filter(c => c.risk_tier === tier).length}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Case ID</th>
                <th>Current step</th>
                <th>Supplier</th>
                <th>PO value</th>
                <th>Time left</th>
                <th>Deadline risk</th>
                <th>Drivers</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => {
                const pct = Math.round(c.breach_prob * 100);
                const color =
                  c.risk_tier === "High"
                    ? "var(--crimson)"
                    : c.risk_tier === "Medium"
                      ? "var(--amber)"
                      : "var(--teal)";
                return (
                  <React.Fragment key={c.case_id}>
                  <tr>
                    <td className="mono" style={{ fontWeight: 500 }}>{c.case_id}</td>
                    <td>{c.current_activity}</td>
                    <td className="mono" style={{ color: "var(--ink-2)" }}>{c.supplier}</td>
                    <td className="mono">{Math.round(c.po_amount).toLocaleString()} MAD</td>
                    <td className="mono">{c.predicted_remaining_hrs.toFixed(1)}h</td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div className="meter" style={{ width: 58 }}>
                          <div className="meter__fill" style={{ width: `${pct}%`, background: color }} />
                        </div>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 600, color }}>
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td>
                      <button className="btn btn--sm" aria-expanded={expanded === c.case_id}
                        aria-label={`Risk drivers for ${c.case_id}`}
                        onClick={() => setExpanded(expanded === c.case_id ? null : c.case_id)}>
                        {expanded === c.case_id ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}
                      </button>
                    </td>
                  </tr>
                  {expanded === c.case_id && (
                    <tr>
                      <td colSpan={7} style={{ background: "var(--bg-well)", padding: "16px 20px" }}>
                        <strong>{c.risk_tier} risk</strong> · {c.drivers.join(" · ") || "No drivers available"}
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })}
              {!visible.length && <tr><td colSpan={7}>No orders in this risk group.</td></tr>}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px" }}>
          <span style={{ marginRight: "auto", color: "var(--ink-2)" }}>
            {filteredCases.length ? `${first + 1}–${first + visible.length} of ${filteredCases.length} orders` : "0 orders"}
          </span>
          <button className="btn btn--sm" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn btn--sm" disabled={first + pageSize >= filteredCases.length} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </section>
      )}
    </>
  );
}
