import React, { useEffect, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Play, ChartNoAxesColumn } from "lucide-react";
import { api, SimulationResponse, SimulationScenarioInput } from "../api/client";
import { useDataset } from "../context/DatasetContext";

const scenarios = [
  { name: "Auto-approve under 5,000 MAD", staff: 2, threshold: 5000, rework: 0, speed: 0, surge: 0 },
  { name: "Combined changes", staff: 3, threshold: 5000, rework: 60, speed: 0, surge: 0 },
  { name: "Add one manager", staff: 3, threshold: 0, rework: 0, speed: 0, surge: 0 },
  { name: "Cut invoice rework by 70%", staff: 2, threshold: 0, rework: 70, speed: 35, surge: 0 },
  { name: "Increase demand by 60%", staff: 2, threshold: 0, rework: 0, speed: 0, surge: 60 },
];
const sliders = [
  { key: "staff", title: "Approval managers", min: 1, max: 6, step: 1, unit: "" },
  { key: "threshold", title: "Auto-approve below", min: 0, max: 15000, step: 1000, unit: " MAD" },
  { key: "rework", title: "Reduce invoice rework", min: 0, max: 90, step: 10, unit: "%" },
  { key: "speed", title: "Speed up invoice checks", min: 0, max: 70, step: 5, unit: "%" },
  { key: "surge", title: "Increase demand", min: 0, max: 100, step: 10, unit: "%" },
] as const;

type SavedRun = Pick<SimulationResponse, "scenario_name" | "baseline" | "simulated" | "delta"> &
  Partial<Pick<SimulationResponse, "calibration" | "monte_carlo">> & { id: number; created_at: string };
const signed = (n: number) => (n > 0 ? "+" : "") + n.toLocaleString();
const money = (n: number) => Math.round(n).toLocaleString() + " MAD";

function Comparison({ run }: { run: SavedRun }) {
  const { simulated, baseline, delta, monte_carlo: range } = run;
  const data = Object.entries(baseline.wait_by_activity).map(([activity, value]) => ({
    activity, Baseline: value, Simulated: simulated.wait_by_activity[activity],
  }));
  const metrics = [
    ["Cycle time", (simulated.avg_cycle_hrs / 24).toFixed(1) + " days", signed(delta.cycle_time_pct) + "%", -delta.cycle_time_pct],
    ["On time", simulated.sla_compliance_pct.toFixed(1) + "%", signed(delta.sla_compliance_pts) + " pts", delta.sla_compliance_pts],
    ["Cases / month", simulated.throughput_per_month.toLocaleString(), signed(delta.throughput_pct) + "%", delta.throughput_pct],
  ] as const;
  return (
    <section className="sheet" style={{ minWidth: 0 }}>
      <div className="sheet__head" style={{ flexWrap: "wrap" }}>
        <h2 className="sheet-title" style={{ overflowWrap: "anywhere" }}>{run.scenario_name}</h2>
        {run.calibration && <span className="badge badge--teal">Calibration {run.calibration.calibration_accuracy_pct}%</span>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12, padding: "14px 0 20px", borderBottom: "1px solid var(--border)" }}>
        {metrics.map(([label, value, change, gain]) => (
          <div key={label}>
            <div style={{ color: "var(--ink-2)", fontSize: 13 }}>{label}</div>
            <div style={{ fontSize: 23, fontWeight: 700, letterSpacing: "-0.035em" }}>{value}</div>
            <span style={{ fontSize: 12, color: gain < 0 ? "var(--crimson)" : "var(--teal)" }}>{change} vs baseline</span>
          </div>
        ))}
      </div>
      <h3 className="sheet-title" style={{ margin: "20px 0 10px" }}>Average wait by activity</h3>
      <div style={{ width: "100%", height: Math.max(225, data.length * 32 + 60) }}>
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16, top: 2 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" horizontal={false} />
            <XAxis type="number" tick={{ fill: "var(--ink-2)", fontSize: 12 }} axisLine={false} tickLine={false} unit="h" />
            <YAxis type="category" dataKey="activity" width={143} interval={0} axisLine={false} tickLine={false}
              tick={{ fill: "var(--ink-2)", fontSize: 12 }} tickFormatter={s => s.length > 23 ? s.slice(0, 21) + "…" : s} />
            <Tooltip cursor={{ fill: "var(--bg-well)" }} formatter={value => value + " h"} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Baseline" fill="#aebad0" barSize={8} radius={[0, 4, 4, 0]} />
            <Bar dataKey="Simulated" fill="var(--accent)" barSize={8} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 12, borderTop: "1px solid var(--border)", marginTop: 18, paddingTop: 16 }}>
        <div>
          <div style={{ color: "var(--ink-2)", fontSize: 13 }}>Estimated first-year net impact</div>
          <strong style={{ fontSize: 20, color: delta.net_annual_impact_mad >= 0 ? "var(--teal)" : "var(--crimson)" }}>{money(delta.net_annual_impact_mad)}</strong>
        </div>
        <span>{delta.payback_months > 0 ? delta.payback_months + " months to payback" : "No payback estimate"}</span>
      </div>
      {range && (
        <details style={{ marginTop: 16, color: "var(--ink-2)", fontSize: 13 }}>
          <summary style={{ cursor: "pointer" }}>Variation across {range.replications} simulation runs</summary>
          <p style={{ marginTop: 10 }}>Cycle time ranged from {range.cycle_time_min_hrs} to {range.cycle_time_max_hrs} hours. On-time completion ranged from {range.sla_compliance_min_pct}% to {range.sla_compliance_max_pct}%.</p>
          {range.cycle_time_ci95_hrs && range.sla_compliance_ci95_pct && (
            <p>95% confidence intervals for the simulated means are {range.cycle_time_ci95_hrs.join(" to ")} hours for cycle time and {range.sla_compliance_ci95_pct.join("% to ")}% for on-time completion.</p>
          )}
        </details>
      )}
    </section>
  );
}

export const DigitalTwinPage: React.FC = () => {
  const { activeDataset } = useDataset();
  if (!activeDataset) return (
    <div className="empty-sheet">
      <h1 className="page-title">Digital twin</h1>
      <p className="page-desc">Load an event log to simulate changes to your process.</p>
    </div>
  );
  return <Lab key={activeDataset.id} datasetId={activeDataset.id} />;
};

function Lab({ datasetId }: { datasetId: number }) {
  const { pendingSimPreset, setPendingSimPreset } = useDataset();
  const [draft, setDraft] = useState(scenarios[0]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SavedRun | null>(null);
  const [history, setHistory] = useState<SavedRun[]>([]);
  const [error, setError] = useState("");
  const previousPreset = useRef<SimulationScenarioInput | null>(null);
  const presetIndex = scenarios.findIndex(p => sliders.every(({key}) => p[key] === draft[key]));

  async function executeSimulation(override?: SimulationScenarioInput) {
    setRunning(true);
    setError("");
    try {
      const payload = override ?? {
        scenario_name: draft.name.trim(),
        resource_capacities: { "Manager Approval": draft.staff },
        auto_approve_threshold: draft.threshold,
        rework_reduction_pct: draft.rework,
        speedup_activity: draft.speed > 0 ? "Invoice Verification" : null,
        speedup_pct: draft.speed,
        demand_surge_pct: draft.surge,
        num_cases: 400,
      };
      const res = await api.runSimulation(datasetId, payload);
      const saved = { ...res, id: res.simulation_run_id, created_at: new Date().toISOString() };
      setResult(saved);
      setHistory(rows => [saved, ...rows.filter(row => row.id !== saved.id)].slice(0, 20));
    } catch {
      setError("Simulation failed. Check your connection and try again.");
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    let subscribed = true;
    api.listSimulations(datasetId).then(rows => {
      if (subscribed) setHistory(recent => [...recent, ...rows.filter(row => !recent.some(r => r.id === row.id))].slice(0, 20));
    }).catch(() => { if (subscribed) setError("Could not load saved runs. You can still try a new simulation."); });
    return () => { subscribed = false; };
  }, [datasetId]);

  useEffect(() => {
    if (!pendingSimPreset || previousPreset.current === pendingSimPreset) return;
    previousPreset.current = pendingSimPreset;
    setDraft({
      name: pendingSimPreset.scenario_name || "Advisor recommendation",
      staff: pendingSimPreset.resource_capacities?.["Manager Approval"] ?? 2,
      threshold: pendingSimPreset.auto_approve_threshold ?? 0,
      rework: pendingSimPreset.rework_reduction_pct ?? 0,
      speed: pendingSimPreset.speedup_pct ?? 0,
      surge: pendingSimPreset.demand_surge_pct ?? 0,
    });
    executeSimulation({ ...pendingSimPreset, num_cases: 400 });
    setPendingSimPreset(null);
  }, [pendingSimPreset]);

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Digital twin</h1>
          <p className="page-desc">Compare proposed changes with a baseline simulated from your event log.</p>
        </div>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 29%) minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        <aside className="sheet" style={{ display: "grid", gap: 18, minWidth: 0 }}>
          <h2 className="sheet-title">Scenario settings</h2>
          <label style={{ display: "grid", gap: 6 }}>
            Preset
            <select className="control" value={presetIndex} style={{ width: "100%", minWidth: 0 }}
              onChange={e => setDraft(scenarios[Number(e.target.value)])}>
              {presetIndex < 0 && <option value={-1} disabled>Custom scenario</option>}
              {scenarios.map((scenario, i) => <option key={scenario.name} value={i}>{scenario.name}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            Scenario name
            <input className="control" value={draft.name} onChange={e=>setDraft({...draft, name:e.target.value})} />
          </label>
          {sliders.map(({ key, title, unit, ...limits }) => (
            <label key={key} style={{ display: "grid", gap: 8 }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                {title} <strong style={{ color: "var(--accent)", whiteSpace: "nowrap" }}>{draft[key].toLocaleString()}{unit}</strong>
              </span>
              <input type="range" className="slider" {...limits} value={draft[key]}
                onChange={e=>setDraft({...draft,[key]:Number(e.target.value)})} />
            </label>
          ))}
          <button className="btn btn--primary" style={{ width: "100%", height: 42 }} onClick={()=>executeSimulation()} disabled={running || !draft.name.trim()}>
            <Play size={15} /> {running ? "Simulating…" : "Run simulation"}
          </button>
          <small style={{ color: "var(--ink-2)", textAlign: "center" }}>5 runs of 400 cases each</small>
        </aside>
        <div style={{ display: "grid", gap: 20, minWidth: 0, gridTemplateColumns:"minmax(0,1fr)" }} aria-busy={running}>
          {error && <p role="alert" className="sheet">{error}</p>}
          {result || history.length ? (
            <Comparison run={result ?? history[0]} />
          ) : (
            <section className="sheet" style={{ textAlign: "center", padding: "72px 26px" }}>
              <ChartNoAxesColumn size={34} color="var(--accent)" />
              <h2 className="sheet-title" style={{ fontSize: 19, margin: "14px 0 6px" }}>{running ? "Simulating your scenario…" : "Ready to compare"}</h2>
              <p style={{ color: "var(--ink-2)", maxWidth: "48ch", margin: "auto" }}>Choose a preset or adjust the settings, then run a simulation to compare waiting times, on-time completion and annual impact.</p>
            </section>
          )}
          {history.length > 0 && (
            <details className="sheet">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Saved runs ({history.length})</summary>
              <div className="table-wrap" style={{ marginTop: 16 }}>
                <table className="table">
                  <thead><tr><th>Scenario</th><th>Cycle</th><th>On time</th><th>Annual impact</th></tr></thead>
                  <tbody>
                    {history.map(h => (
                      <tr key={h.id}>
                        <td><button className="btn btn--sm" style={{ whiteSpace:"normal", height:"auto", padding: "6px 9px" }} onClick={()=>setResult(h)}>{h.scenario_name}</button></td>
                        <td>{signed(h.delta.cycle_time_pct)}%</td>
                        <td>{signed(h.delta.sla_compliance_pts)} pts</td>
                        <td style={{color:h.delta.net_annual_impact_mad>=0?"var(--teal)":"var(--crimson)"}}>{money(h.delta.net_annual_impact_mad)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
