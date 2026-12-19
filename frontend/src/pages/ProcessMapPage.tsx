import React, { useEffect, useMemo, useState } from "react";
import { Background, BackgroundVariant, Controls, Edge, MarkerType, Node, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { api, ConformanceResponse, ProcessMapNode, ProcessMapResponse, VariantsResponse } from "../api/client";
import { useDataset } from "../context/DatasetContext";

export const ProcessMapPage: React.FC = () => {
  const { activeDataset } = useDataset();
  const [mapData, setMapData] = useState<ProcessMapResponse | null>(null);
  const [variants, setVariants] = useState<VariantsResponse | null>(null);
  const [conformance, setConformance] = useState<ConformanceResponse | null>(null);
  const [mode, setMode] = useState<"performance" | "frequency">("performance");
  const [selectedNode, setSelectedNode] = useState<ProcessMapNode | null>(null);
  const [loading, setLoading] = useState(false);

  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    if (!activeDataset) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    setVariants(null);
    setConformance(null);
    api.getProcessMap(activeDataset.id).then(pm => {
      if (!active) return;
      setMapData(pm);
      setSelectedNode(pm.nodes.find(n => n.is_bottleneck) ?? pm.nodes[0] ?? null);
    }).catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    api.getVariants(activeDataset.id).then(v => { if (active) setVariants(v); })
      .catch(() => { if (active) setVariants(null); });
    api.getConformance(activeDataset.id).then(c => { if (active) setConformance(c); })
      .catch(() => { if (active) setConformance(null); });
    return () => { active = false; };
  }, [activeDataset, attempt]);

  const rfNodes: Node[] = useMemo(() => {
    if (!mapData) return [];
    return mapData.nodes.map((n) => {
      const topBarColor =
        mode === "performance"
          ? n.bottleneck_score >= 70
            ? "#DC2626"
            : n.bottleneck_score >= 40
              ? "#B45309"
              : "#1D4ED8"
          : "#1D4ED8";

      const isSelected = selectedNode?.id === n.id;

      return {
        id: n.id,
        position: n.position,
        data: {
          label: (
            <div style={{ textAlign: "left" }}>
              <div
                style={{
                  height: 3,
                  background: topBarColor,
                  margin: "-10px -12px 9px",
                  borderRadius: "6px 6px 0 0",
                }}
              />
              <div
                style={{
                  fontFamily: "Plus Jakarta Sans, sans-serif",
                  fontWeight: 600,
                  fontSize: 12.5,
                  color: "#141413",
                  marginBottom: 5,
                }}
              >
                {n.label}
              </div>
              <div
                className="mono"
                style={{
                  fontSize: 11,
                  color: "#52514C",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                {mode === "performance" ? (
                  <>
                    <span>{n.avg_service_time_hrs.toFixed(1)}h wait</span>
                    <span style={{ color: n.bottleneck_score >= 70 ? "#DC2626" : "#7A7870", fontWeight: 600 }}>
                      {n.bottleneck_score}/100
                    </span>
                  </>
                ) : (
                  <>
                    <span>{n.frequency.toLocaleString()} events</span>
                    <span>{n.resource_count} staff</span>
                  </>
                )}
              </div>
            </div>
          ),
        },
        style: {
          background: n.is_bottleneck && mode === "performance" ? "#FEF2F2" : "#FFFFFF",
          border: `${isSelected ? 2 : 1}px solid ${isSelected ? "#1D4ED8" : n.is_bottleneck && mode === "performance" ? "#FCA5A5" : "#D6D3C9"}`,
          borderRadius: 7,
          width: 222,
          padding: "10px 12px",
          boxShadow: isSelected
            ? "0 4px 12px rgba(29, 78, 216, 0.14)"
            : "0 1px 3px rgba(20, 20, 19, 0.06)",
          cursor: "pointer",
        },
      };
    });
  }, [mapData, mode, selectedNode]);

  const rfEdges: Edge[] = useMemo(() => {
    if (!mapData) return [];
    return mapData.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      animated: e.is_rework_loop,
      label: mode === "performance" ? `${e.avg_waiting_time_hrs.toFixed(1)}h` : `${e.frequency}`,
      labelStyle: {
        fill: e.is_rework_loop ? "#DC2626" : "#52514C",
        fontSize: 10.5,
        fontFamily: "JetBrains Mono",
        fontWeight: 500,
      },
      labelBgStyle: { fill: "#FFFFFF", fillOpacity: 0.94, stroke: "#E2E0D8" },
      labelBgPadding: [4, 2] as [number, number],
      labelBgBorderRadius: 3,
      style: {
        stroke: e.is_rework_loop
          ? "#DC2626"
          : mode === "performance" && e.bottleneck_severity >= 60
            ? "#B45309"
            : "#64748B",
        strokeWidth: e.is_rework_loop ? 2 : Math.max(1.2, Math.min(3.2, e.frequency / 500)),
        strokeDasharray: e.is_rework_loop ? "6 4" : undefined,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: e.is_rework_loop ? "#DC2626" : "#64748B",
      },
    }));
  }, [mapData, mode]);

  if (!activeDataset) {
    return (
      <div className="empty-sheet">
        <h1 className="page-title" style={{ marginBottom: 8 }}>Process discovery</h1>
        <p className="page-desc">Import an event log to trace the steps in each order.</p>
      </div>
    );
  }

  if (failed) return <div className="api-warning" role="alert">
    Couldn’t load the process map. <button className="btn" onClick={() => retry(n => n + 1)}>Retry</button>
  </div>;
  if (loading || !mapData) {
    return (
      <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontSize: 13, color: "var(--ink-2)" }}>Discovering process graph &amp; variants...</span>
        <div className="progress-line" />
      </div>
    );
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Process map</h1>
          <p className="page-desc">
            Select a step to inspect waiting times. Dashed red paths show rework.
          </p>
        </div>
        <div className="segmented" role="tablist" aria-label="Graph overlay mode">
          <button
            className={`segmented__btn ${mode === "performance" ? "is-active" : ""}`}
            onClick={() => setMode("performance")}
          >
            Bottleneck heatmap
          </button>
          <button
            className={`segmented__btn ${mode === "frequency" ? "is-active" : ""}`}
            onClick={() => setMode("frequency")}
          >
            Frequency view
          </button>
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 302px", gap: 20, alignItems: "stretch" }}>
        <div className="flow-canvas" style={{ height: "clamp(430px, 58vh, 650px)" }}>
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            fitView
            onNodeClick={(_, node) => {
              const found = mapData.nodes.find((n) => n.id === node.id) ?? null;
              setSelectedNode(found);
            }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#D4D1C7" />
            <Controls />
          </ReactFlow>
        </div>

        <aside className="sheet" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18 }}>
          <div>
            <div className="sheet__head">
              <h2 className="sheet-title">Activity inspector</h2>
              {selectedNode?.is_bottleneck && <span className="badge badge--crimson">Bottleneck</span>}
            </div>

            {selectedNode ? (
              <>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700, marginBottom: 14 }}>
                  {selectedNode.label}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div style={{ background: "var(--bg-well)", padding: 11, borderRadius: 6 }}>
                    <div style={{ fontSize: 11.5, color: "var(--ink-3)" }}>Mean wait</div>
                    <div className="mono" style={{ fontSize: 17, fontWeight: 600, color: selectedNode.is_bottleneck ? "var(--crimson)" : "var(--ink)" }}>
                      {selectedNode.avg_service_time_hrs.toFixed(1)}h
                    </div>
                  </div>
                  <div style={{ background: "var(--bg-well)", padding: 11, borderRadius: 6 }}>
                    <div style={{ fontSize: 11.5, color: "var(--ink-3)" }}>Assigned staff</div>
                    <div className="mono" style={{ fontSize: 17, fontWeight: 600 }}>
                      {selectedNode.resource_count}
                    </div>
                  </div>
                  <div style={{ background: "var(--bg-well)", padding: 11, borderRadius: 6 }}>
                    <div style={{ fontSize: 11.5, color: "var(--ink-3)" }}>Executions</div>
                    <div className="mono" style={{ fontSize: 17, fontWeight: 600 }}>
                      {selectedNode.frequency.toLocaleString()}
                    </div>
                  </div>
                  <div style={{ background: "var(--bg-well)", padding: 11, borderRadius: 6 }}>
                    <div style={{ fontSize: 11.5, color: "var(--ink-3)" }}>Total cost</div>
                    <div className="mono" style={{ fontSize: 17, fontWeight: 600 }}>
                      {(selectedNode.total_cost / 1000).toFixed(1)}k
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <p style={{ color: "var(--ink-3)" }}>Select a node on the canvas to inspect metrics.</p>
            )}
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-2)", marginBottom: 8 }}>
              Detected rework loops ({mapData.rework_loops.length})
            </div>
            {mapData.rework_loops.slice(0, 3).map((loop) => (
              <div
                key={loop.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 12,
                  padding: "6px 0",
                  borderTop: "1px solid var(--border)",
                }}
              >
                <span style={{ color: "var(--ink-2)" }}>
                  {loop.source.split(" ")[0]} → {loop.target.split(" ")[0]}
                </span>
                <span className="mono" style={{ color: "var(--crimson)", fontWeight: 500 }}>
                  {loop.frequency}× · +{loop.avg_waiting_time_hrs.toFixed(0)}h
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {conformance && <details className="analysis-details">
        <summary>Compliance and supplier performance</summary>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.15fr)", gap: 20, alignItems: "start" }}>
          <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
            <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
              <h2 className="sheet-title">Conformance checking (token replay)</h2>
              <span className="badge badge--teal mono">Fitness {conformance.overall_fitness_pct}%</span>
            </div>
            <div style={{ padding: "0 22px 14px", display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, color: "var(--ink-2)" }}>
              <span>
                Conformant: <strong className="mono" style={{ color: "var(--teal)" }}>{conformance.conformant_cases}</strong> ({conformance.conformant_rate_pct}%)
              </span>
              <span>
                Non-conformant: <strong className="mono" style={{ color: "var(--crimson)" }}>{conformance.non_conformant_cases}</strong>
              </span>
              <span>
                Happy-path avg: <strong className="mono">{conformance.conformant_avg_cycle_hrs}h</strong>
              </span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Violation type</th>
                    <th>Cases</th>
                    <th>Share</th>
                    <th>Delta vs happy path</th>
                  </tr>
                </thead>
                <tbody>
                  {conformance.violation_breakdown.map((v) => (
                    <tr key={v.violation}>
                      <td style={{ fontSize: 12.5 }}>{v.violation}</td>
                      <td className="mono">{v.case_count}</td>
                      <td className="mono">{v.share_pct}%</td>
                      <td className="mono" style={{ color: v.delta_vs_conformant_hrs > 0 ? "var(--crimson)" : "var(--teal)", fontWeight: 600 }}>
                        {v.delta_vs_conformant_hrs > 0 ? "+" : ""}{v.delta_vs_conformant_hrs}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
            <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
              <h2 className="sheet-title">Supplier transit latency decomposition</h2>
              <span className="badge badge--amber mono">Goods Receipt wait</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Cases</th>
                    <th>Avg transit</th>
                    <th>P95 transit</th>
                    <th>SLA breach</th>
                  </tr>
                </thead>
                <tbody>
                  {conformance.supplier_latency.map((s) => (
                    <tr key={s.supplier}>
                      <td className="mono" style={{ fontWeight: s.is_slow_supplier ? 600 : 400 }}>
                        {s.supplier} {s.is_slow_supplier && <span className="badge badge--crimson" style={{ marginLeft: 6 }}>Slow</span>}
                      </td>
                      <td className="mono">{s.case_count}</td>
                      <td className="mono">{s.avg_goods_receipt_hrs}h</td>
                      <td className="mono">{s.p95_goods_receipt_hrs}h</td>
                      <td className="mono" style={{ color: s.sla_breach_pct >= 35 ? "var(--crimson)" : "var(--ink-2)" }}>
                        {s.sla_breach_pct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </details>}

      {variants && <details className="analysis-details">
        <summary>Order paths and exceptions</summary>
        <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
          <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
            <h2 className="sheet-title">Top execution variants</h2>
            <span className="badge badge--accent mono">{variants.variants.length} dominant paths</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Observed sequence</th>
                  <th>Cases</th>
                  <th>Share</th>
                  <th>Avg duration</th>
                  <th>Conformance</th>
                </tr>
              </thead>
              <tbody>
                {variants.variants.slice(0, 6).map((v) => (
                  <tr key={v.rank}>
                    <td className="mono" style={{ color: "var(--ink-3)" }}>{v.rank}</td>
                    <td style={{ fontSize: 12.5, color: "var(--ink-2)" }}>{v.path.join(" → ")}</td>
                    <td className="mono">{v.case_count}</td>
                    <td className="mono">{v.share_pct}%</td>
                    <td className="mono">{(v.avg_duration_hrs / 24).toFixed(1)}d</td>
                    <td>
                      {v.is_happy_path ? (
                        <span className="badge badge--teal">Happy path</span>
                      ) : (
                        <span className="badge badge--crimson">{v.deviations.join(" · ")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </details>}
    </>
  );
};
