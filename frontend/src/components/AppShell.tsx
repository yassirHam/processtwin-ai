import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity, ArrowLeft, Boxes, ChevronDown, ChevronRight, Database, GitFork,
  LayoutDashboard, Layers3, PanelLeft, Plus, Sparkles, Workflow
} from "lucide-react";
import { useDataset } from "../context/DatasetContext";

const groups = [
  { label: "Analysis", items: [
    { to: "/overview", key: "1", label: "Overview", icon: LayoutDashboard },
    { to: "/process-map", key: "2", label: "Process map", icon: GitFork },
    { to: "/predictions", key: "3", label: "Predictions", icon: Activity },
  ]},
  { label: "Planning", items: [
    { to: "/digital-twin", key: "4", label: "Digital twin", icon: Boxes },
    { to: "/advisor", key: "5", label: "AI advisor", icon: Sparkles },
  ]},
  { label: "Data", items: [
    { to: "/datasets", key: "7", label: "Event logs", icon: Database },
    { to: "/pipeline", key: "6", label: "Pipeline", icon: Workflow },
  ]},
];
const pages = groups.flatMap(group => group.items);

export function AppShell({ children }: { children: ReactNode }) {
  const { datasets, activeDataset, setActiveDatasetId, initializing, datasetError, refreshDatasets } = useDataset();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [compact, setCompact] = useState(false);
  const current = pages.find(item => item.to === pathname);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    const title = document.title;
    document.title = current?.label + " · ProcessTwin AI";
    return () => { document.title = title; };
  }, [pathname, current]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      const el = event.target as HTMLElement;
      if (el.isContentEditable || el.matches("input,select,textarea") || event.metaKey || event.ctrlKey || event.altKey) return;
      const item = pages.find(page => page.key === event.key);
      if (item) {
        event.preventDefault();
        navigate(item.to);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [navigate]);

  return (
    <div className={compact ? "shell compact" : "shell"}>
      <aside className="rail">
        <Link className="rail-logo" to="/" aria-label="ProcessTwin home">
          <img src="/twin.svg" alt="" /><span>ProcessTwin <sup>AI</sup></span>
        </Link>
        <nav aria-label="Primary navigation">
          {groups.map(group => (
            <div className="rail-group" key={group.label}>
              <h2>{group.label}</h2>
              {group.items.map(({ to, icon: Icon, label, key }) => (
                <NavLink to={to} key={to} title={label + " (" + key + ")"} aria-label={label} aria-keyshortcuts={key}>
                  <Icon size={18} /><span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="rail-art" aria-hidden="true">
          <svg viewBox="0 0 240 160" fill="none">
            {Array.from({length: 38}, (_, i) => (
              <path key={i} d={`M-8 ${32+i*2.6} C90 ${180-i*3.8} 120 ${-70+i*5} 251 ${76+i*1.7}`}
                stroke={i < 18 ? "#869cff" : "#52ded3"} opacity={.13 + (i % 7)*.04} strokeWidth=".9"/>
            ))}
          </svg>
        </div>
        <Link to="/" className="rail-home" aria-label="Back to product tour"><ArrowLeft size={17}/><span>Product tour</span></Link>
      </aside>
      <div className="work-area">
        <header className="workbar">
          <button className="rail-toggle" aria-label="Toggle sidebar" aria-expanded={!compact} onClick={() => setCompact(v => !v)}><PanelLeft size={18}/></button>
          <div className="crumb">Workspace <ChevronRight size={14}/> <strong>{current?.label}</strong></div>
          <label className="log-choice">
            <Layers3 size={17}/>
            <select aria-label="Active event log" value={activeDataset?.id ?? ""} disabled={!datasets.length}
              onChange={event => setActiveDatasetId(Number(event.target.value))}>
              {!datasets.length && <option value="">{initializing ? "Loading event logs…" : datasetError ? "Logs unavailable" : "No event log"}</option>}
              {datasets.map(log => (
                <option value={log.id} key={log.id}>
                  {datasets.some(d => d.id !== log.id && d.name === log.name) ? "#"+log.id+" · " : ""}{log.name}
                </option>
              ))}
            </select>
            <ChevronDown size={15}/>
          </label>
          {pathname !== "/datasets" && <Link className="btn" to="/datasets"><Plus size={16}/> Import log</Link>}
        </header>
        <main className="canvas">
          <div className="canvas__inner">
            {datasetError && <div className="api-warning" role="alert">{datasetError}
              <button className="btn" onClick={refreshDatasets}>Retry connection</button>
            </div>}
            {initializing ? <p role="status">Loading event logs…</p> : (!datasetError || datasets.length > 0) && <div className="tool-content" key={pathname === "/datasets" ? "registry" : activeDataset?.id}>{children}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}
