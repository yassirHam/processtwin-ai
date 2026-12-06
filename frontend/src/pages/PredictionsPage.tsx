import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RefreshCw } from "lucide-react";
import { api, PredictionsResponse } from "../api/client";
import { useDataset } from "../context/DatasetContext";

export const PredictionsPage: React.FC = () => {
  const { activeDataset } = useDataset();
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
    if (!activeDataset) return;
    const res = await api.getPredictions(activeDataset.id);
    setData(res);
  };

  useEffect(() => {
    fetchPredictions();
  }, [activeDataset]);

  const handleRetrain = async () => {
    if (!activeDataset) return;
    setTraining(true);
    try {
      await api.trainModels(activeDataset.id);
      await fetchPredictions();
    } finally {
      setTraining(false);
    }
  };

  const handleScoreCase = async () => {
    if (!activeDataset) return;
    const res = await api.predictCase(activeDataset.id, caseInput);
    setCaseResult(res);
  };

  if (!activeDataset) {
    return (
      <div className="empty-sheet">
        <h1 className="page-title" style={{ marginBottom: 8 }}>Predictive intelligence</h1>
        <p className="page-desc">Load a dataset to train XGBoost cycle-time and SLA breach models.</p>
      </div>
    );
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

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Predictive intelligence</h1>
          <p className="page-desc">
            Prefix-trained XGBoost remaining cycle-time regression and SLA breach probability scoring.
          </p>
        </div>
        <button className="btn btn--primary" onClick={handleRetrain} disabled={training}>
          <RefreshCw size={14} /> {training ? "Retraining..." : "Retrain models"}
        </button>
      </header>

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
          <div className="kpi-item__sub">20% holdout validation</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">High-risk active POs</div>
          <div className="kpi-item__value" style={{ color: "var(--crimson)" }}>
            {data.cases.filter((c) => c.risk_tier === "High").length}
          </div>
          <div className="kpi-item__sub">of {data.cases.length} monitored</div>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(320px, 1fr)", gap: 20, alignItems: "start" }}>
        <section className="sheet">
          <div className="sheet__head">
            <h2 className="sheet-title">Top delay drivers (feature importance)</h2>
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

        <section className="sheet">
          <div className="sheet__head">
            <h2 className="sheet-title">Interactive case risk scorer</h2>
            <span className="badge badge--accent">Live inference</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
            <label style={{ display: "grid", gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Current step</span>
              <select
                className="control"
                value={caseInput.current_activity}
                onChange={(e) => setCaseInput({ ...caseInput, current_activity: e.target.value })}
              >
                <option>Budget Verification</option>
                <option>Manager Approval</option>
                <option>Vendor Selection</option>
                <option>Issue Purchase Order</option>
                <option>Goods Receipt</option>
                <option>Invoice Verification</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Supplier</span>
              <select
                className="control"
                value={caseInput.supplier}
                onChange={(e) => setCaseInput({ ...caseInput, supplier: e.target.value })}
              >
                {["Supplier_A", "Supplier_B", "Supplier_C", "Supplier_D", "Supplier_E", "Supplier_F"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  )
                )}
              </select>
            </label>
            <label style={{ display: "grid", gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>PO amount (MAD)</span>
              <input
                type="number"
                className="control mono"
                value={caseInput.po_amount}
                onChange={(e) => setCaseInput({ ...caseInput, po_amount: Number(e.target.value) })}
              />
            </label>
            <label style={{ display: "grid", gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Elapsed hours</span>
              <input
                type="number"
                className="control mono"
                value={caseInput.elapsed_hours}
                onChange={(e) => setCaseInput({ ...caseInput, elapsed_hours: Number(e.target.value) })}
              />
            </label>
          </div>

          <button className="btn btn--primary" style={{ width: "100%" }} onClick={handleScoreCase}>
            Score purchase order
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
      </div>

      <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
        <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
          <h2 className="sheet-title">At-risk purchase orders</h2>
          <div className="segmented">
            {(["ALL", "High", "Medium", "Low"] as const).map((tier) => (
              <button
                key={tier}
                className={`segmented__btn ${riskFilter === tier ? "is-active" : ""}`}
                onClick={() => setRiskFilter(tier)}
              >
                {tier}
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
                <th>Est. remaining</th>
                <th style={{ width: 155 }}>Breach probability</th>
                <th>Attributed drivers</th>
              </tr>
            </thead>
            <tbody>
              {filteredCases.slice(0, 16).map((c) => {
                const pct = Math.round(c.breach_prob * 100);
                const color =
                  c.risk_tier === "High"
                    ? "var(--crimson)"
                    : c.risk_tier === "Medium"
                      ? "var(--amber)"
                      : "var(--teal)";
                return (
                  <tr key={c.case_id}>
                    <td className="mono" style={{ fontWeight: 500 }}>{c.case_id}</td>
                    <td>{c.current_activity}</td>
                    <td className="mono" style={{ color: "var(--ink-2)" }}>{c.supplier}</td>
                    <td className="mono">{Math.round(c.po_amount).toLocaleString()} MAD</td>
                    <td className="mono">{c.predicted_remaining_hrs.toFixed(1)}h</td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div className="meter" style={{ width: 78 }}>
                          <div className="meter__fill" style={{ width: `${pct}%`, background: color }} />
                        </div>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 600, color }}>
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5, color: "var(--ink-2)" }}>{c.drivers.join(" · ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};
