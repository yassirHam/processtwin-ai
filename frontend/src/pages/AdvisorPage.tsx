import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Copy, Download, FileText, ShieldAlert, Sparkles } from "lucide-react";
import { AdvisorResponse, api } from "../api/client";
import { useDataset } from "../context/DatasetContext";

const renderInlineMarkdown = (text: string): React.ReactNode[] => {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} style={{ fontWeight: 600, color: "var(--ink)" }}>
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="mono"
          style={{
            fontSize: "0.88em",
            background: "var(--bg-well)",
            border: "1px solid var(--border)",
            borderRadius: 4,
            padding: "1px 5px",
            color: "var(--accent)",
          }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
};

const MarkdownDocument: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    if (line.startsWith("# ")) {
      blocks.push(
        <h2
          key={i}
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: "var(--ink)",
            margin: "0 0 8px",
            paddingBottom: 10,
            borderBottom: "1px solid var(--border)",
          }}
        >
          {renderInlineMarkdown(line.slice(2))}
        </h2>
      );
      i += 1;
      continue;
    }

    if (line.startsWith("## ")) {
      blocks.push(
        <h3
          key={i}
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 15.5,
            fontWeight: 700,
            color: "var(--ink)",
            margin: "18px 0 6px",
          }}
        >
          {renderInlineMarkdown(line.slice(3))}
        </h3>
      );
      i += 1;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h4
          key={i}
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 13.5,
            fontWeight: 600,
            color: "var(--ink)",
            margin: "12px 0 4px",
          }}
        >
          {renderInlineMarkdown(line.slice(4))}
        </h4>
      );
      i += 1;
      continue;
    }

    // Markdown table
    if (line.startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      const parseRow = (r: string) =>
        r
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(tableLines[0]);
      const rows = tableLines.slice(2).map(parseRow);
      blocks.push(
        <div key={`tbl-${i}`} className="table-wrap" style={{ margin: "10px 0 14px", border: "1px solid var(--border)", borderRadius: 6 }}>
          <table className="table">
            <thead>
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx}>{renderInlineMarkdown(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} style={{ fontSize: 13 }}>
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Bullet list
    if (line.startsWith("- ") || line.startsWith("* ")) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith("- ") || lines[i].trim().startsWith("* "))) {
        items.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          style={{
            margin: "4px 0 10px",
            paddingLeft: 20,
            display: "grid",
            gap: 6,
            color: "var(--ink-2)",
            fontSize: 13.5,
            lineHeight: 1.6,
          }}
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    blocks.push(
      <p key={i} style={{ margin: "4px 0 10px", fontSize: 14, lineHeight: 1.68, color: "var(--ink-2)", maxWidth: "78ch" }}>
        {renderInlineMarkdown(line)}
      </p>
    );
    i += 1;
  }

  return <div style={{ display: "flex", flexDirection: "column" }}>{blocks}</div>;
};

export const AdvisorPage: React.FC = () => {
  const { activeDataset, setPendingSimPreset } = useDataset();
  const [brief, setBrief] = useState<AdvisorResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<"rendered" | "raw">("rendered");
  const [panel, setPanel] = useState("Recommendations");
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();

  const loadBrief = async () => {
    if (!activeDataset) return;
    setLoading(true);
    setFailed(false);
    try {
      const res = await api.generateAdvisor(activeDataset.id);
      setBrief(res);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setBrief(null);
    const timer = window.setTimeout(loadBrief, 0);
    return () => window.clearTimeout(timer);
  }, [activeDataset]);

  const handleExportMarkdown = () => {
    if (!activeDataset || !brief?.markdown_report) return;
    const blob = new Blob([brief.markdown_report], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `processtwin-brief-dataset-${activeDataset.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    if (!brief?.markdown_report) return;
    await navigator.clipboard.writeText(brief.markdown_report);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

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
        <h1 className="page-title" style={{ marginBottom: 8 }}>AI advisor</h1>
        <p className="page-desc">Load a dataset to generate a grounded operational diagnosis and action plan.</p>
      </div>
    );
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">AI advisor</h1>
          <p className="page-desc">
            Review the main causes of delay and test proposed changes in the digital twin.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {brief?.markdown_report && (
            <button className="btn" onClick={handleExportMarkdown}>
              <FileText size={14} /> Download brief
            </button>
          )}
          <button className="btn" onClick={handleExport}>
            <Download size={14} /> Export JSON
          </button>
          <button className="btn btn--primary" onClick={loadBrief} disabled={loading}>
            <Sparkles size={14} /> {loading ? "Generating..." : "Regenerate brief"}
          </button>
        </div>
      </header>

      {failed && <div role="alert" className="api-warning">Couldn’t generate a brief. Use Regenerate brief to retry.</div>}
      {brief ? (
        <>
          <div className="segmented" role="group" aria-label="Advisor sections" style={{alignSelf:"flex-start"}}>
            {["Recommendations", "Root causes", "Full brief"].map(name => (
              <button key={name} className={"segmented__btn"+(panel===name?" is-active":"")} aria-pressed={panel===name} onClick={()=>setPanel(name)}>{name}</button>
            ))}
          </div>
          {panel==="Full brief" &&
          <section className="sheet">
            <div className="sheet__head">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h2 className="sheet-title">Executive brief</h2>
                <span className="badge badge--accent mono">{brief.provider}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {brief.markdown_report && (
                  <>
                    <div className="segmented" role="tablist" aria-label="Brief display format">
                      <button
                        className={`segmented__btn ${viewMode === "rendered" ? "is-active" : ""}`}
                        onClick={() => setViewMode("rendered")}
                      >
                        Rendered
                      </button>
                      <button
                        className={`segmented__btn ${viewMode === "raw" ? "is-active" : ""}`}
                        onClick={() => setViewMode("raw")}
                      >
                        Raw .md
                      </button>
                    </div>
                    <button className="btn btn--sm" onClick={handleCopyMarkdown}>
                      <Copy size={13} /> {copied ? "Copied" : "Copy"}
                    </button>
                  </>
                )}
              </div>
            </div>
            {brief.markdown_report ? (
              viewMode === "rendered" ? (
                <MarkdownDocument content={brief.markdown_report} />
              ) : (
                <pre
                  className="mono"
                  style={{
                    margin: 0,
                    padding: 16,
                    borderRadius: 6,
                    background: "var(--bg-well)",
                    border: "1px solid var(--border)",
                    fontSize: 12.5,
                    lineHeight: 1.6,
                    overflowX: "auto",
                    whiteSpace: "pre-wrap",
                    color: "var(--ink)",
                  }}
                >
                  {brief.markdown_report}
                </pre>
              )
            ) : (
              <p style={{ fontSize: 15, lineHeight: 1.68, color: "var(--ink)", maxWidth: "74ch" }}>
                {brief.executive_summary}
              </p>
            )}
          </section>}

          {panel==="Root causes" && <section className="sheet">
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
          </section>}

          {panel==="Recommendations" && <section className="sheet">
            <div className="sheet__head">
              <h2 className="sheet-title">Recommended interventions</h2>
              <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
                Select an option to test it in the digital twin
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
          </section>}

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
      ) : failed ? null : (
        <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", gap: 10 }}>
          <span style={{ fontSize: 13, color: "var(--ink-2)" }}>Generating executive brief...</span>
          <div className="progress-line" />
        </div>
      )}
    </>
  );
};
