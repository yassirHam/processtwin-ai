import React, { useEffect, useRef } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import gsap from "gsap";
import {
  BrainCircuit,
  Cpu,
  Database,
  GitBranch,
  LayoutDashboard,
  Sparkles,
} from "lucide-react";
import { useDataset } from "../context/DatasetContext";

const NAV_ITEMS = [
  { to: "/", key: "1", label: "Overview", icon: LayoutDashboard },
  { to: "/process-map", key: "2", label: "Process Map", icon: GitBranch },
  { to: "/predictions", key: "3", label: "Predictive ML", icon: BrainCircuit },
  { to: "/digital-twin", key: "4", label: "Digital Twin", icon: Cpu },
  { to: "/advisor", key: "5", label: "AI Advisor", icon: Sparkles },
  { to: "/datasets", key: "6", label: "Data Ingestion", icon: Database },
];

const ProcessTwinLogo: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    {/* Physical process frame */}
    <path
      d="M4 9.5L11.5 4.5L19 9.5V18.5L11.5 23.5L4 18.5V9.5Z"
      stroke="#141413"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    {/* Digital Twin mirrored offset layer */}
    <path
      d="M9 9.5L16.5 4.5L24 9.5V18.5L16.5 23.5L9 18.5V9.5Z"
      stroke="#1D4ED8"
      strokeWidth="1.9"
      strokeLinejoin="round"
      fill="rgba(29, 78, 216, 0.08)"
    />
    {/* Synchronization axis */}
    <circle cx="14" cy="14" r="2.2" fill="#0F766E" />
  </svg>
);

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { datasets, activeDataset, setActiveDatasetId, loadingSample, loadSampleLog } = useDataset();
  const navigate = useNavigate();
  const location = useLocation();
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const hit = NAV_ITEMS.find((r) => r.key === e.key);
      if (hit) {
        e.preventDefault();
        navigate(hit.to);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  useEffect(() => {
    const el = innerRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0, y: 6 },
        { opacity: 1, y: 0, duration: 0.26, ease: "power3.out", clearProps: "transform" }
      );
    }, el);
    return () => ctx.revert();
  }, [location.pathname]);

  return (
    <div className="shell">
      <header className="masthead">
        <div className="masthead__top">
          <div className="masthead__left">
            <NavLink to="/" className="wordmark">
              <ProcessTwinLogo />
              <span className="wordmark__text">
                ProcessTwin<span className="wordmark__accent">AI</span>
              </span>
            </NavLink>

            <span className="masthead__slash" aria-hidden="true">/</span>

            <div className="log-switcher">
              <select
                aria-label="Active event log"
                className="log-switcher__select"
                value={activeDataset?.id ?? ""}
                onChange={(e) => setActiveDatasetId(Number(e.target.value))}
                disabled={datasets.length === 0}
              >
                {datasets.length === 0 ? (
                  <option value="">No event log loaded</option>
                ) : (
                  datasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))
                )}
              </select>
              {activeDataset && (
                <span className="badge mono">
                  {activeDataset.case_count.toLocaleString()} cases
                </span>
              )}
            </div>
          </div>

          <div className="masthead__right">
            <span className="engine-pill">
              <span className="engine-pill__dot" aria-hidden="true" />
              SimPy · XGBoost
            </span>
            <button className="btn btn--primary" onClick={loadSampleLog} disabled={loadingSample}>
              {loadingSample ? "Loading sample..." : "Load sample log"}
            </button>
          </div>
        </div>

        <nav className="subnav" aria-label="Primary navigation">
          <div className="subnav__inner">
            <div className="subnav__links">
              {NAV_ITEMS.map(({ to, key, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) => `subnav__tab${isActive ? " is-active" : ""}`}
                >
                  <Icon size={15} strokeWidth={1.85} />
                  <span>{label}</span>
                  <span className="subnav__kbd">{key}</span>
                </NavLink>
              ))}
            </div>
            <div className="subnav__meta mono">
              Procurement P2P · Équipe 11
            </div>
          </div>
        </nav>
      </header>

      <main className="canvas">
        <div className="canvas__inner" ref={innerRef}>
          {children}
        </div>
      </main>
    </div>
  );
};
