import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Play } from "lucide-react";
import { api, SimulationResponse } from "../api/client";
import { useDataset } from "../context/DatasetContext";

export const DigitalTwinPage: React.FC = () => {
  const { activeDataset, pendingSimPreset, setPendingSimPreset } = useDataset();

  const [scenarioName, setScenarioName] = useState("Auto-Approve < 5,000 MAD");
  const [managerCap, setManagerCap] = useState(2);
  const [autoApprove, setAutoApprove] = useState(5000);
  const [reworkReduction, setReworkReduction] = useState(0);
  const [speedupPct, setSpeedupPct] = useState(0);
  const [demandSurge, setDemandSurge] = useState(0);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  const executeSimulation = async (override?: any) => {
    if (!activeDataset) return;
    setRunning(true);
    try {
      const payload = override ?? {
        scenario_name: scenarioName,
        resource_capacities: { "Manager Approval": managerCap },
        auto_approve_threshold: autoApprove,
        rework_reduction_pct: reworkReduction,
        speedup_activity: speedupPct > 0 ? "Invoice Verification" : null,
        speedup_pct: speedupPct,
        demand_surge_pct: demandSurge,
        num_cases: 350,
      };
      const res = await api.runSimulation(activeDataset.id, payload);
      setResult(res);
      const sims = await api.listSimulations(activeDataset.id);
      setHistory(sims);
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (!activeDataset) return;
    if (pendingSimPreset) {
      setScenarioName(pendingSimPreset.scenario_name || "Advisor Recommendation");
      setManagerCap(pendingSimPreset.resource_capacities?.["Manager Approval"] ?? 2);
      setAutoApprove(pendingSimPreset.auto_approve_threshold ?? 0);
      setReworkReduction(pendingSimPreset.rework_reduction_pct ?? 0);
      setSpeedupPct(pendingSimPreset.speedup_pct ?? 0);
      setDemandSurge(pendingSimPreset.demand_surge_pct ?? 0);
      executeSimulation({ ...pendingSimPreset, num_cases: 350 });
      setPendingSimPreset(null);
    } else {
      api.listSimulations(activeDataset.id).then(setHistory);
    }
  }, [activeDataset, pendingSimPreset]);

  if (!activeDataset) {
    return (
      <div className="empty-sheet">
        <h1 className="page-title" style={{ marginBottom: 8 }}>Digital Twin lab</h1>
        <p className="page-desc">
          Load a dataset to calibrate a SimPy discrete-event simulation from historical event logs.
        </p>
      </div>
    );
  }

  const waitChartData = result
    ? Object.keys(result.baseline.wait_by_activity).map((act) => ({
        activity: act
          .replace("Create Purchase Request", "Create PR")
          .replace("Budget Verification", "Budget")
          .replace("Manager Approval", "Approval")
          .replace("Vendor Selection", "Vendor")
          .replace("Issue Purchase Order", "Issue PO")
          .replace("Goods Receipt", "Goods Rec.")
          .replace("Invoice Verification", "Invoice")
          .replace("Payment Executed", "Payment"),
        Baseline: result.baseline.wait_by_activity[act],
        Simulated: result.simulated.wait_by_activity[act],
      }))
    : [];

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Digital Twin simulation lab</h1>
          <p className="page-desc">
            SimPy discrete-event simulator calibrated from real inter-arrival, service, and rework
            distributions.
          </p>
        </div>
        {result && (
          <span className="badge badge--teal mono">
            Calibration accuracy: {result.calibration.calibration_accuracy_pct}%
          </span>
        )}
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "336px minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        <aside className="sheet" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="sheet-title">Scenario controls</h2>
            <span className="badge mono">3 reps · 350 cases</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <button
              className="btn btn--sm"
              onClick={() => {
                setScenarioName("Auto-Approve < 5k MAD");
                setManagerCap(2);
                setAutoApprove(5000);
                setReworkReduction(0);
                setSpeedupPct(0);
                setDemandSurge(0);
              }}
            >
              Auto-approve &lt; 5k
            </button>
            <button
              className="btn btn--sm"
              onClick={() => {
                setScenarioName("Add 1 Manager");
                setManagerCap(3);
                setAutoApprove(0);
                setReworkReduction(0);
                setSpeedupPct(0);
                setDemandSurge(0);
              }}
            >
              +1 Manager
            </button>
            <button
              className="btn btn--sm"
              onClick={() => {
                setScenarioName("3-Way Invoice Match");
                setManagerCap(2);
                setAutoApprove(0);
                setReworkReduction(70);
                setSpeedupPct(35);
                setDemandSurge(0);
              }}
            >
              Cut rework 70%
            </button>
            <button
              className="btn btn--sm"
              onClick={() => {
                setScenarioName("Peak Surge +60%");
                setManagerCap(2);
                setAutoApprove(0);
                setReworkReduction(0);
                setSpeedupPct(0);
                setDemandSurge(60);
              }}
            >
              Surge +60%
            </button>
          </div>

          <label style={{ display: "grid", gap: 5 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Scenario name</span>
            <input
              className="control"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
            />
          </label>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                <span style={{ color: "var(--ink-2)" }}>Manager Approval staff</span>
                <span className="mono" style={{ fontWeight: 600, color: "var(--accent)" }}>
                  {managerCap} managers
                </span>
              </div>
              <input
                type="range"
                className="slider"
                min={1}
                max={6}
                value={managerCap}
                onChange={(e) => setManagerCap(Number(e.target.value))}
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                <span style={{ color: "var(--ink-2)" }}>Auto-approve POs under</span>
                <span className="mono" style={{ fontWeight: 600, color: "var(--accent)" }}>
                  {autoApprove.toLocaleString()} MAD
                </span>
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={15000}
                step={1000}
                value={autoApprove}
                onChange={(e) => setAutoApprove(Number(e.target.value))}
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                <span style={{ color: "var(--ink-2)" }}>Invoice rework reduction</span>
                <span className="mono" style={{ fontWeight: 600, color: "var(--accent)" }}>
                  {reworkReduction}%
                </span>
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={90}
                step={10}
                value={reworkReduction}
                onChange={(e) => setReworkReduction(Number(e.target.value))}
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                <span style={{ color: "var(--ink-2)" }}>Invoice RPA speedup</span>
                <span className="mono" style={{ fontWeight: 600, color: "var(--accent)" }}>
                  {speedupPct}%
                </span>
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={70}
                step={5}
                value={speedupPct}
                onChange={(e) => setSpeedupPct(Number(e.target.value))}
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                <span style={{ color: "var(--ink-2)" }}>Demand surge stress test</span>
                <span className="mono" style={{ fontWeight: 600, color: demandSurge > 0 ? "var(--amber)" : "var(--ink-3)" }}>
                  +{demandSurge}%
                </span>
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={100}
                step={10}
                value={demandSurge}
                onChange={(e) => setDemandSurge(Number(e.target.value))}
              />
            </div>
          </div>

          <button className="btn btn--primary" style={{ width: "100%", height: 40 }} onClick={() => executeSimulation()} disabled={running}>
            <Play size={14} /> {running ? "Simulating..." : "Run simulation"}
          </button>
        </aside>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {result ? (
            <>
              <section className="kpi-strip kpi-strip--4">
                <div className="kpi-item">
                  <div className="kpi-item__label">Simulated cycle</div>
                  <div className="kpi-item__value">{(result.simulated.avg_cycle_hrs / 24).toFixed(1)}d</div>
                  <div
                    className="kpi-item__sub"
                    style={{
                      color: result.delta.cycle_time_pct <= 0 ? "var(--teal)" : "var(--crimson)",
                      fontWeight: 600,
                    }}
                  >
                    {result.delta.cycle_time_pct > 0 ? "+" : ""}
                    {result.delta.cycle_time_pct}% vs {(result.baseline.avg_cycle_hrs / 24).toFixed(1)}d
                  </div>
                </div>

                <div className="kpi-item">
                  <div className="kpi-item__label">SLA compliance</div>
                  <div className="kpi-item__value">{result.simulated.sla_compliance_pct.toFixed(1)}%</div>
                  <div
                    className="kpi-item__sub"
                    style={{
                      color: result.delta.sla_compliance_pts >= 0 ? "var(--teal)" : "var(--crimson)",
                      fontWeight: 600,
                    }}
                  >
                    {result.delta.sla_compliance_pts >= 0 ? "+" : ""}
                    {result.delta.sla_compliance_pts} pts
                  </div>
                </div>

                <div className="kpi-item">
                  <div className="kpi-item__label">Throughput / mo</div>
                  <div className="kpi-item__value">{result.simulated.throughput_per_month}</div>
                  <div className="kpi-item__sub">
                    {result.delta.throughput_pct >= 0 ? "+" : ""}
                    {result.delta.throughput_pct}% cases/mo
                  </div>
                </div>

                <div className="kpi-item">
                  <div className="kpi-item__label">Est. net annual ROI</div>
                  <div
                    className="kpi-item__value"
                    style={{
                      color: result.delta.net_annual_impact_mad >= 0 ? "var(--teal)" : "var(--crimson)",
                    }}
                  >
                    {(result.delta.net_annual_impact_mad / 1000).toFixed(0)}k
                  </div>
                  <div className="kpi-item__sub">
                    MAD · Payback {result.delta.payback_months}m
                  </div>
                </div>
              </section>

              <section className="sheet">
                <div className="sheet__head">
                  <div>
                    <h2 className="sheet-title">Waiting time per activity (Before vs. After)</h2>
                    <div style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 2 }}>
                      Mean queue + handling wait in hours across 3 SimPy replications
                    </div>
                  </div>
                </div>
                <div style={{ width: "100%", height: 270 }}>
                  <ResponsiveContainer>
                    <BarChart data={waitChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke="#ECEAE3" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="activity"
                        stroke="#7A7870"
                        tick={{ fill: "#52514C", fontSize: 11.5, fontFamily: "JetBrains Mono" }}
                      />
                      <YAxis
                        stroke="#7A7870"
                        tick={{ fill: "#7A7870", fontSize: 11.5, fontFamily: "JetBrains Mono" }}
                        unit="h"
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
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Baseline" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Simulated" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </>
          ) : (
            <section className="sheet" style={{ padding: "40px 28px" }}>
              <h2 className="sheet-title" style={{ fontSize: 18, marginBottom: 6 }}>Ready to simulate</h2>
              <p style={{ color: "var(--ink-2)", maxWidth: "56ch" }}>
                Choose a scenario preset or tune capacity, auto-approval, and rework levers on the
                left panel, then click <strong>Run simulation</strong> to compare against the
                calibrated historical baseline.
              </p>
            </section>
          )}

          {history.length > 0 && (
            <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
              <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
                <h2 className="sheet-title">Saved scenario runs</h2>
                <span className="badge mono">{history.length} recorded</span>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Scenario</th>
                      <th>Cycle delta</th>
                      <th>SLA shift</th>
                      <th>Net annual ROI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.slice(0, 8).map((h) => (
                      <tr key={h.id}>
                        <td style={{ fontWeight: 500 }}>{h.scenario_name}</td>
                        <td
                          className="mono"
                          style={{
                            color: h.delta.cycle_time_pct <= 0 ? "var(--teal)" : "var(--crimson)",
                            fontWeight: 600,
                          }}
                        >
                          {h.delta.cycle_time_pct > 0 ? "+" : ""}
                          {h.delta.cycle_time_pct}%
                        </td>
                        <td className="mono">
                          {h.delta.sla_compliance_pts >= 0 ? "+" : ""}
                          {h.delta.sla_compliance_pts} pts
                        </td>
                        <td className="mono" style={{ color: "var(--teal)", fontWeight: 600 }}>
                          {Math.round(h.delta.net_annual_impact_mad).toLocaleString()} MAD
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
};
