import React from "react";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";
import { AppShell } from "./components/AppShell";
import { DatasetProvider } from "./context/DatasetContext";
import { OverviewPage } from "./pages/OverviewPage";
import { useLocation } from "react-router-dom";

const AdvisorPage = React.lazy(() => import("./pages/AdvisorPage").then(m => ({ default: m.AdvisorPage })));
const DatasetsPage = React.lazy(() => import("./pages/DatasetsPage").then(m => ({ default: m.DatasetsPage })));
const DigitalTwinPage = React.lazy(() => import("./pages/DigitalTwinPage").then(m => ({ default: m.DigitalTwinPage })));
const PipelinePage = React.lazy(() => import("./pages/PipelinePage").then(m => ({ default: m.PipelinePage })));
const PredictionsPage = React.lazy(() => import("./pages/PredictionsPage").then(m => ({ default: m.PredictionsPage })));
const ProcessMapPage = React.lazy(() => import("./pages/ProcessMapPage").then(m => ({ default: m.ProcessMapPage })));

class ToolBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="empty-sheet" role="alert">
        <h2>This view couldn’t open</h2>
        <p>Reload to get the latest version, or choose another tool from the sidebar.</p>
        <button className="btn btn--primary" onClick={() => window.location.reload()}>Reload view</button>
      </section>
    );
  }
}

function Workspace() {
  const { pathname } = useLocation();
  return (
    <DatasetProvider>
      <AppShell>
        <ToolBoundary key={pathname}>
          <React.Suspense fallback={<p role="status">Loading view…</p>}>
            <Outlet />
          </React.Suspense>
        </ToolBoundary>
      </AppShell>
    </DatasetProvider>
  );
}

export const App: React.FC = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route element={<Workspace />}>
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/process-map" element={<ProcessMapPage />} />
        <Route path="/predictions" element={<PredictionsPage />} />
        <Route path="/digital-twin" element={<DigitalTwinPage />} />
        <Route path="/advisor" element={<AdvisorPage />} />
        <Route path="/pipeline" element={<PipelinePage />} />
        <Route path="/datasets" element={<DatasetsPage />} />
      </Route>
    </Routes>
  </BrowserRouter>
);

export default App;
