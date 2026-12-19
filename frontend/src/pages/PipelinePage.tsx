import React, { useEffect, useMemo, useState } from "react";
import { Background, BackgroundVariant, Controls, Edge, MarkerType, Node, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { CheckCircle2, ExternalLink, Layers, Play } from "lucide-react";
import { api, PipelineRunResponse, PipelineStatusResponse } from "../api/client";
import { useDataset } from "../context/DatasetContext";

const LAYER_COLORS = {
  bronze: { bar: "#B45309", soft: "#FFFBEB", border: "#FDE68A", label: "Bronze" },
  silver: { bar: "#52514C", soft: "#F1EFE9", border: "#CCC9BE", label: "Silver" },
  gold: { bar: "#0F766E", soft: "#F0FDFA", border: "#99F6E4", label: "Gold" },
};

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export const PipelinePage: React.FC = () => {
  const { activeDataset } = useDataset();
  const [status, setStatus] = useState<PipelineStatusResponse | null>(null);
  const [runResult, setRunResult] = useState<PipelineRunResponse | null>(null);
  const [running, setRunning] = useState(false);

  const [error,setError]=useState("");
  const loadStatus = async () => {
    if (!activeDataset) return;
    setError("");
    try {
      setStatus(await api.getPipelineStatus(activeDataset.id));
    } catch {
      setError("Couldn’t load pipeline status. Try refreshing.");
    }
  };

  useEffect(() => {
    setStatus(null);
    setRunResult(null);
    loadStatus();
  }, [activeDataset]);

  const handleRunDag = async () => {
    if (!activeDataset) return;
    setRunning(true);
    try {
      const res = await api.runPipeline(activeDataset.id);
      setRunResult(res);
      await loadStatus();
    } catch {
      setError("The pipeline run failed. Check the log and try again.");
    } finally {
      setRunning(false);
    }
  };

  const runById = useMemo(() => {
    const m = new Map<string, PipelineRunResponse["tasks"][number]>();
    runResult?.tasks.forEach((t) => m.set(t.task_id, t));
    return m;
  }, [runResult]);

  const rfNodes: Node[] = useMemo(() => {
    if (!status) return [];
    return status.dag_blueprint.map((task) => {
      const style = LAYER_COLORS[task.layer];
      const exec = runById.get(task.task_id);
      return {
        id: task.task_id,
        position: task.position,
        data: {
          label: (
            <div style={{ textAlign: "left" }}>
              <div
                style={{
                  height: 3,
                  background: style.bar,
                  margin: "-10px -12px 8px",
                  borderRadius: "6px 6px 0 0",
                }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 4 }}>
                <span className="mono" style={{ fontSize: 10, fontWeight: 600, color: style.bar, textTransform: "uppercase" }}>
                  {style.label}
                </span>
                {exec && (
                  <span className="mono" style={{ fontSize: 10, color: "#0F766E", display: "inline-flex", alignItems: "center", gap: 3 }}>
                    <CheckCircle2 size={11} /> {exec.duration_ms}ms
                  </span>
                )}
              </div>
              <div style={{ fontFamily: "Plus Jakarta Sans, sans-serif", fontWeight: 600, fontSize: 12.5, color: "#141413" }}>
                {task.label}
              </div>
              <div style={{ fontSize: 11, color: "#52514C", marginTop: 3 }}>{task.description}</div>
            </div>
          ),
        },
        style: {
          background: exec ? style.soft : "#FFFFFF",
          border: `1.5px solid ${exec ? style.bar : "#D6D3C9"}`,
          borderRadius: 7,
          width: 230,
          padding: "10px 12px",
          boxShadow: "0 1px 3px rgba(20, 20, 19, 0.06)",
        },
      };
    });
  }, [status, runById]);

  const rfEdges: Edge[] = useMemo(() => {
    if (!status) return [];
    const edges: Edge[] = [];
    for (const task of status.dag_blueprint) {
      for (const up of task.upstream) {
        edges.push({
          id: `${up}->${task.task_id}`,
          source: up,
          target: task.task_id,
          animated: Boolean(runResult) || running,
          style: {
            stroke: runResult ? "#0F766E" : "#1D4ED8",
            strokeWidth: 2,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: runResult ? "#0F766E" : "#1D4ED8",
          },
        });
      }
    }
    return edges;
  }, [status, runResult, running]);

  if (!activeDataset) {
    return (
      <div className="empty-sheet">
        <h1 className="page-title" style={{ marginBottom: 8 }}>Data pipeline</h1>
        <p className="page-desc">Import an event log to start the pipeline.</p>
      </div>
    );
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Data pipeline</h1>
          <p className="page-desc">
            Follow the event log from its raw snapshot to analysis tables.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a className="btn" href="http://localhost:8080" target="_blank" rel="noreferrer">
            Airflow UI <ExternalLink size={13} />
          </a>
          <a className="btn" href="http://localhost:9001" target="_blank" rel="noreferrer">
            MinIO Console <ExternalLink size={13} />
          </a>
          <button className="btn btn--primary" onClick={handleRunDag} disabled={running}>
            <Play size={14} /> {running ? "Running DAG..." : "Run pipeline"}
          </button>
        </div>
      </header>

      {error && <div role="alert" className="api-warning">{error}<button className="btn" onClick={loadStatus}>Refresh</button></div>}
      <section className="kpi-strip kpi-strip--4">
        <div className="kpi-item">
          <div className="kpi-item__label">Storage backend</div>
          <div className="kpi-item__value" style={{ fontSize: 20 }}>
            {status?.storage_backend ?? "local-lakehouse"}
          </div>
          <div className="kpi-item__sub">S3-compatible MinIO ready</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">Bronze objects</div>
          <div className="kpi-item__value" style={{ color: "var(--amber)" }}>
            {status?.layers.bronze.length ?? 0}
          </div>
          <div className="kpi-item__sub">Immutable raw snapshots</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">Silver objects</div>
          <div className="kpi-item__value">{status?.layers.silver.length ?? 0}</div>
          <div className="kpi-item__sub">Cleaned &amp; UTC-normalized</div>
        </div>
        <div className="kpi-item">
          <div className="kpi-item__label">Gold marts</div>
          <div className="kpi-item__value" style={{ color: "var(--teal)" }}>
            {status?.layers.gold.length ?? 0}
          </div>
          <div className="kpi-item__sub">
            {runResult ? `Last run: ${runResult.total_duration_ms}ms` : "KPIs, ML, Twin & Brief"}
          </div>
        </div>
      </section>

      <div className="flow-canvas" style={{ height: 420 }}>
        <ReactFlow nodes={rfNodes} edges={rfEdges} fitView>
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#D4D1C7" />
          <Controls />
        </ReactFlow>
      </div>

      {status && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 18 }}>
          {(["bronze", "silver", "gold"] as const).map((layer) => {
            const cfg = LAYER_COLORS[layer];
            const files = status.layers[layer];
            return (
              <section key={layer} className="sheet">
                <div className="sheet__head">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Layers size={15} color={cfg.bar} />
                    <h2 className="sheet-title">{cfg.label} bucket</h2>
                  </div>
                  <span className="badge mono">{files.length} files</span>
                </div>
                {files.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                    No objects materialized yet. Click <strong>Run pipeline</strong> above.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {files.map((f) => (
                      <div
                        key={f.file}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "8px 10px",
                          background: "var(--bg-well)",
                          borderRadius: 6,
                          fontSize: 12,
                        }}
                      >
                        <span className="mono" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {f.file}
                        </span>
                        <span className="mono" style={{ color: "var(--ink-3)", flex: "none", marginLeft: 8 }}>
                          {formatBytes(f.bytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
};
