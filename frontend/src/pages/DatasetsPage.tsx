import React, { useState } from "react";
import { UploadCloud } from "lucide-react";
import { api } from "../api/client";
import { useDataset } from "../context/DatasetContext";

const TARGET_FIELDS = ["case_id", "activity", "timestamp", "resource", "cost", "po_amount"] as const;

export const DatasetsPage: React.FC = () => {
  const { datasets, loadSampleLog, loadingSample, refreshDatasets, setActiveDatasetId } = useDataset();
  const [file, setFile] = useState<File | null>(null);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [name, setName] = useState("Custom Procurement Log");
  const [slaDays, setSlaDays] = useState(10);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const onFileSelect = async (selected: File | null) => {
    setFile(selected);
    setStatus(null);
    if (!selected) {
      setCsvHeaders([]);
      setMapping({});
      return;
    }
    if (selected.name.toLowerCase().endsWith(".xes") || selected.name.toLowerCase().endsWith(".xml")) {
      setCsvHeaders([]);
      setMapping({});
      return;
    }
    const firstChunk = await selected.slice(0, 4096).text();
    const headerLine = firstChunk.split(/\r?\n/)[0] || "";
    const cols = headerLine
      .split(",")
      .map((c) => c.trim().replace(/^"|"$/g, ""))
      .filter(Boolean);
    setCsvHeaders(cols);

    const autoMap: Record<string, string> = {};
    for (const target of TARGET_FIELDS) {
      const exact = cols.find((c) => c.toLowerCase() === target);
      if (exact) autoMap[target] = exact;
    }
    setMapping(autoMap);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setStatus(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", name);
      form.append("column_mapping", JSON.stringify(mapping));
      form.append("sla_threshold_hours", String(slaDays * 24));
      const ds = await api.uploadDataset(form);
      await refreshDatasets();
      setActiveDatasetId(ds.id);
      setStatus({
        kind: "ok",
        text: `Ingested ${ds.case_count.toLocaleString()} cases (${ds.row_count.toLocaleString()} events).`,
      });
    } catch (err: any) {
      setStatus({ kind: "err", text: `Upload failed: ${err.message}` });
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Data ingestion</h1>
          <p className="page-desc">
            Upload CSV or IEEE XES event logs with interactive column mapping, or load the
            1,500-case Purchase-to-Pay benchmark dataset.
          </p>
        </div>
        <button className="btn btn--primary" onClick={loadSampleLog} disabled={loadingSample}>
          {loadingSample ? "Loading sample..." : "Load benchmark P2P log"}
        </button>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(280px, 1fr)", gap: 20, alignItems: "start" }}>
        <form className="sheet" onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="sheet__head" style={{ marginBottom: 4 }}>
            <h2 className="sheet-title">Upload CSV or IEEE XES event log</h2>
            <span className="badge badge--accent">CSV + XES 2.0</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
            <label style={{ display: "grid", gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Dataset name</span>
              <input className="control" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={{ display: "grid", gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>SLA target (days)</span>
              <input
                type="number"
                className="control mono"
                min={1}
                max={90}
                value={slaDays}
                onChange={(e) => setSlaDays(Number(e.target.value))}
              />
            </label>
          </div>

          <label style={{ display: "grid", gap: 5 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>Event log file (.csv or .xes)</span>
            <input
              type="file"
              accept=".csv,.xes,.xml"
              className="control"
              style={{ paddingTop: 6 }}
              onChange={(e) => onFileSelect(e.target.files?.[0] ?? null)}
            />
          </label>

          {csvHeaders.length > 0 && (
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-2)", marginBottom: 10 }}>
                Column mapping preview ({csvHeaders.length} columns detected)
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                {TARGET_FIELDS.map((target) => (
                  <label key={target} style={{ display: "grid", gap: 4 }}>
                    <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                      {target}
                    </span>
                    <select
                      className="control"
                      value={mapping[target] ?? ""}
                      onChange={(e) => setMapping({ ...mapping, [target]: e.target.value })}
                    >
                      <option value="">(auto / omit)</option>
                      {csvHeaders.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          <button className="btn btn--primary" type="submit" disabled={!file || uploading}>
            <UploadCloud size={15} /> {uploading ? "Ingesting..." : "Ingest event log"}
          </button>

          {status && (
            <div className={`badge ${status.kind === "ok" ? "badge--teal" : "badge--crimson"}`}>
              {status.text}
            </div>
          )}
        </form>

        <aside className="sheet" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 className="sheet-title">Benchmark P2P dataset</h2>
          <p style={{ color: "var(--ink-2)", fontSize: 13.5, lineHeight: 1.6 }}>
            Deterministic 6-month procurement event log (1,500 cases) with 4 verifiable operational
            inefficiencies:
          </p>
          <ul style={{ margin: 0, paddingLeft: 18, color: "var(--ink-2)", fontSize: 13, display: "grid", gap: 6 }}>
            <li>2-manager queue bottleneck at Manager Approval (~45% low-value POs &lt; 5k MAD).</li>
            <li>~22% invoice mismatch rework loop back to Issue PO / Budget Verification.</li>
            <li>Supplier_D &amp; Supplier_F delivery delays (+4 to +8 days).</li>
            <li>~8% maverick spend skipping Budget Verification.</li>
          </ul>
        </aside>
      </div>

      <section className="sheet" style={{ padding: 0, overflow: "hidden" }}>
        <div className="sheet__head" style={{ padding: "18px 22px 0", marginBottom: 14 }}>
          <h2 className="sheet-title">Ingested datasets</h2>
          <span className="badge mono">{datasets.length} stored</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Source file</th>
                <th>Cases</th>
                <th>Events</th>
                <th>SLA target</th>
              </tr>
            </thead>
            <tbody>
              {datasets.map((d) => (
                <tr key={d.id} onClick={() => setActiveDatasetId(d.id)} style={{ cursor: "pointer" }}>
                  <td className="mono" style={{ color: "var(--accent)", fontWeight: 600 }}>#{d.id}</td>
                  <td style={{ fontWeight: 500 }}>{d.name}</td>
                  <td className="mono" style={{ color: "var(--ink-2)" }}>{d.filename}</td>
                  <td className="mono">{d.case_count.toLocaleString()}</td>
                  <td className="mono">{d.row_count.toLocaleString()}</td>
                  <td className="mono">{(d.sla_threshold_hours / 24).toFixed(0)}d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};
