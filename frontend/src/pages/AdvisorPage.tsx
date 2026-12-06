import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Download, ShieldAlert, Sparkles } from "lucide-react";
import { AdvisorResponse, api } from "../api/client";
import { useDataset } from "../context/DatasetContext";

export const AdvisorPage: React.FC = () => {
  const { activeDataset, setPendingSimPreset } = useDataset();
  const [brief, setBrief] = useState<AdvisorResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const loadBrief = async () => {
    if (!activeDataset) return;
    setLoading(true);
    try {
      const res = await api.generateAdvisor(activeDataset.id);
      setBrief(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBrief();
  }, [activeDataset]);

  const handleExport = async () => {
    if (!activeDataset) return;
    const bundle = await api.exportReport(activeDataset.id);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `processtwin-report-dataset-${activeDataset.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!activeDataset) {
    return (
      <div className="empty-sheet">
        <h1 className="page-title" style={{ marginBottom: 8 }}>AI optimization advisor</h1>
        <p className="page-desc">Load a dataset to generate a grounded operational diagnosis and action plan.</p>
      </div>
    );
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">AI optimization advisor</h1>
          <p className="page-desc">
            Executive diagnosis grounded in event-log telemetry with 1-click Digital Twin simulation
            presets.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={handleExport}>
            <Download size={14} /> Export analysis bundle
          </button>
          <button className="btn btn--primary" onClick={loadBrief} disabled={loading}>
            <Sparkles size={14} /> {loading ? "Generating..." : "Regenerate brief"}
          </button>
        </div>
      </header>

      {brief ? (
        <>
          <section className="sheet">
            <div className="sheet__head">
              <h2 className="sheet-title">Executive summary</h2>
              <span className="badge badge--accent mono">{brief.provider}</span>
            </div>
            <p style={{ fontSize: 15, lineHeight: 1.68, color: "var(--ink)", maxWidth: "74ch" }}>
              {brief.executive_summary}
            </p>
          </section>

          <section className="sheet">
            <div className="sheet__head">
              <h2 className="sheet-title">Ranked root causes</h2>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16 }}>
              {brief.root_causes.map((rc) => (
                <article
                  key={rc.rank}
                  style={{
                    background: "var(--bg-well)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 16,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)" }}>
                      Cause #{rc.rank}
                    </span>
                    <span className={`badge ${rc.impact === "High" ? "badge--crimson" : "badge--amber"}`}>
                      {rc.impact} impact
                    </span>
                  </div>
                  <h3 style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 600 }}>
                    {rc.title}
                  </h3>
                  <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.55 }}>{rc.evidence}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="sheet">
            <div className="sheet__head">
              <h2 className="sheet-title">Recommended interventions</h2>
              <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                Pre-fills &amp; executes in SimPy Digital Twin
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16 }}>
              {brief.recommendations.map((rec) => (
                <article
                  key={rec.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 18,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: 16,
                  }}
                >
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <span className="badge badge--teal mono">-{rec.expected_cycle_reduction_pct}% cycle</span>
                      <span className="badge">{rec.effort} effort</span>
                    </div>
                    <h3 style={{ fontFamily: "var(--font-display)", fontSize: 15.5, fontWeight: 600, marginBottom: 6 }}>
                      {rec.title}
                    </h3>
                    <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.58 }}>
                      {rec.description}
                    </p>
                  </div>
                  <button
                    className="btn btn--teal"
                    style={{ width: "100%", justifyContent: "space-between" }}
                    onClick={() => {
                      setPendingSimPreset(rec.simpy_parameters);
                      navigate("/digital-twin");
                    }}
                  >
                    <span>Test in Digital Twin</span>
                    <ArrowUpRight size={15} />
                  </button>
                </article>
              ))}
            </div>
          </section>

          <section className="sheet">
            <div className="sheet__head">
              <h2 className="sheet-title">Governance &amp; compliance risks</h2>
              <ShieldAlert size={16} color="var(--amber)" />
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, color: "var(--ink-2)", display: "grid", gap: 8, maxWidth: "72ch" }}>
              {brief.risk_notes.map((note, idx) => (
                <li key={idx} style={{ lineHeight: 1.6 }}>{note}</li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", gap: 10 }}>
          <span style={{ fontSize: 13, color: "var(--ink-2)" }}>Generating executive brief...</span>
          <div className="progress-line" />
        </div>
      )}
    </>
  );
};
