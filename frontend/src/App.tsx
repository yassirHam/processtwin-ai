import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { DatasetProvider } from "./context/DatasetContext";
import { AdvisorPage } from "./pages/AdvisorPage";
import { DatasetsPage } from "./pages/DatasetsPage";
import { DigitalTwinPage } from "./pages/DigitalTwinPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PredictionsPage } from "./pages/PredictionsPage";
import { ProcessMapPage } from "./pages/ProcessMapPage";

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <DatasetProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/process-map" element={<ProcessMapPage />} />
            <Route path="/predictions" element={<PredictionsPage />} />
            <Route path="/digital-twin" element={<DigitalTwinPage />} />
            <Route path="/advisor" element={<AdvisorPage />} />
            <Route path="/datasets" element={<DatasetsPage />} />
          </Routes>
        </AppShell>
      </DatasetProvider>
    </BrowserRouter>
  );
};

export default App;
