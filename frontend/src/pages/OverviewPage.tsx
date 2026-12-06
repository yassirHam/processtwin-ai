import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, ArrowUpRight, Cpu, GitBranch, Sparkles } from "lucide-react";
import { api, OverviewResponse } from "../api/client";
import { useDataset } from "../context/DatasetContext";

export const OverviewPage: React.FC = () => {
  const { activeDataset, loadSampleLog, loadingSample } = useDataset();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!activeDataset) return;
    setLoading(true);
    setError(null);
    api
      .getOverview(activeDataset.id)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [activeDataset]);

  if (!activeDataset) {
    return (
      <section className="empty-sheet">
        <h1 className="page-title" style={{ marginBottom: 8 }}>
          Start with a Purchase-to-Pay event log
        </h1>
        <p className="page-desc" style={{ marginBottom: 20 }}>
          Load the pre-generated 1,500-case procurement dataset to discover real execution paths,
          score active SLA breach risk with XGBoost, and simulate staffing or auto-approval changes
          in the SimPy Digital Twin.
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn btn--primary" onClick={loadSampleLog} disabled={loadingSample}>
            {loadingSample ? "Loading sample log..." : "Load sample procurement log"}
          </button>
          <button className="btn" onClick={() => navigate("/datasets")}>
            Upload custom CSV
          </button>
        </div>
      </section>
    );
  }

  if (loading || !data) {
    return (
      <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontSize: 13, color: "var(--ink-2)" }}>Computing process metrics...</span>
        <div className="progress-line" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="sheet" style={{ borderColor: "var(--crimson-border)", background: "var(--crimson-soft)" }}>
        <strong style={{ color: "var(--crimson)" }}>Failed to load overview:</strong> {error}
      </div>
    );
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Executive overview</h1>
          <p className="page-desc">
            Purchase-to-Pay performance for <strong>{activeDataset.name}</strong> measured against a{" "}
            <span className="mono">{(data.sla_threshold_hours / 24).toFixed(0)}-day</span> SLA target.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn" onClick={() => navigate("/process-map")}>
            <GitBranch size={15} /> Inspect process map
          </button>
          <button className="btn btn--primary" onClick={() => navigate("/digital-twin")}>
            <Cpu size={15} /> Run Digital Twin
          </button>
          <button className="btn" onClick={() => navigate("/advisor")}>
            <Sparkles size={15} /> AI brief
          </button>
        </div>
      </header>

      <section className="kpi-strip" aria-label="Core process KPIs">
        <div className="kpi-item">
          <div className="kpi-item__label">Total cases</div>
          <div className="kpi-item__value">{data.total_cases.toLocaleString()}</div>
          <div className="kpi-item__sub">{data.total_events.toLocaleString()} events</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">Mean cycle time</div>
          <div className="kpi-item__value">{(data.avg_cycle_time_hours / 24).toFixed(1)}d</div>
          <div className="kpi-item__sub">
            {data.avg_cycle_time_hours.toFixed(1)}h avg · {(data.median_cycle_time_hours / 24).toFixed(1)}d med
          </div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">SLA breach rate</div>
          <div className="kpi-item__value" style={{ color: "var(--crimson)" }}>
            {data.sla_breach_rate_pct.toFixed(1)}%
          </div>
          <div className="kpi-item__sub">Over {(data.sla_threshold_hours / 24).toFixed(0)}d target</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">Rework rate</div>
          <div className="kpi-item__value" style={{ color: "var(--amber)" }}>
            {data.rework_rate_pct.toFixed(1)}%
          </div>
          <div className="kpi-item__sub">{data.maverick_rate_pct.toFixed(1)}% maverick paths</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">Total process cost</div>
          <div className="kpi-item__value">{(data.total_process_cost / 1000).toFixed(0)}k</div>
          <div className="kpi-item__sub">MAD execution spend</div>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.85fr) minmax(300px, 1fr)", gap: 20, alignItems: "stretch" }}>
        <section className="sheet">
          <div className="sheet__head">
            <div>
              <h2 className="sheet-title">Monthly cycle time trend</h2>
              <div style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 2 }}>
                Mean end-to-end duration (hours) per monthly cohort
              </div>
            </div>
            <span className="badge badge--accent mono">{data.monthly_trend.length} months</span>
          </div>
          <div style={{ width: "100%", height: 270 }}>
            <ResponsiveContainer>
              <AreaChart data={data.monthly_trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="cobaltArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#ECEAE3" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="month"
                  stroke="#7A7870"
                  tick={{ fill: "#52514C", fontSize: 11.5, fontFamily: "JetBrains Mono" }}
                  axisLine={{ stroke: "#E2E0D8" }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#7A7870"
                  tick={{ fill: "#7A7870", fontSize: 11.5, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  contentStyle={{
                    background: "#FFFFFF",
                    border: "1px solid #CCC9BE",
                    borderRadius: 6,
                    fontFamily: "JetBrains Mono",
                    fontSize: 12,
                    color: "#141413",
                    boxShadow: "0 4px 12px rgba(20,20,19,0.08)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="avg_cycle_hours"
                  name="Mean cycle (h)"
                  stroke="#1D4ED8"
                  strokeWidth={2.2}
                  fill="url(#cobaltArea)"
                  activeDot={{ r: 4, fill: "#1D4ED8", stroke: "#FFFFFF", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <aside className="sheet" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18 }}>
          <div>
            <div className="sheet__head">
              <h2 className="sheet-title">Primary bottleneck</h2>
              <span className="badge badge--crimson">
                <AlertTriangle size={12} /> Critical
              </span>
            </div>

            {data.top_bottleneck ? (
              <>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 22,
                    fontWeight: 700,
                    letterSpacing: "-0.02em",
                    marginBottom: 8,
                  }}
                >
                  {data.top_bottleneck.activity}
                </div>
                <p style={{ fontSize: 13.5, color: "var(--ink-2)", lineHeight: 1.6, marginBottom: 16 }}>
                  Only <strong className="mono">{data.top_bottleneck.resource_count}</strong> actors handle{" "}
                  <strong className="mono">{data.top_bottleneck.frequency.toLocaleString()}</strong> executions,
                  accumulating{" "}
                  <strong className="mono" style={{ color: "var(--crimson)" }}>
                    {Math.round(data.top_bottleneck.total_wait_hrs).toLocaleString()}h
                  </strong>{" "}
                  of total queue wait.
                </p>

                <div style={{ marginBottom: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                    <span style={{ color: "var(--ink-2)" }}>Bottleneck severity</span>
                    <span className="mono" style={{ fontWeight: 600, color: "var(--crimson)" }}>
                      {data.top_bottleneck.bottleneck_score}/100
                    </span>
                  </div>
                  <div className="meter">
                    <div
                      className="meter__fill"
                      style={{
                        width: `${data.top_bottleneck.bottleneck_score}%`,
                        background: "var(--crimson)",
                      }}
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 10,
                    background: "var(--bg-well)",
                    padding: 12,
                    borderRadius: 6,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11.5, color: "var(--ink-3)" }}>Mean wait</div>
                    <div className="mono" style={{ fontSize: 18, fontWeight: 600, color: "var(--crimson)" }}>
                      {data.top_bottleneck.avg_wait_hrs.toFixed(1)}h
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: "var(--ink-3)" }}>Active staff</div>
                    <div className="mono" style={{ fontSize: 18, fontWeight: 600 }}>
                      {data.top_bottleneck.resource_count}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <p style={{ color: "var(--ink-3)" }}>No bottleneck detected.</p>
            )}
          </div>

          <button
            className="btn btn--primary"
            style={{ width: "100%", justifyContent: "space-between" }}
            onClick={() => navigate("/digital-twin")}
          >
            <span>Simulate capacity &amp; auto-approval</span>
            <ArrowUpRight size={15} />
          </button>
        </aside>
      </div>
    </>
  );
};
