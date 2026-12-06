import React, { createContext, useContext, useEffect, useState } from "react";
import { api, DatasetSummary, SimulationScenarioInput } from "../api/client";

interface DatasetContextValue {
  datasets: DatasetSummary[];
  activeDataset: DatasetSummary | null;
  setActiveDatasetId: (id: number) => void;
  loadingSample: boolean;
  loadSampleLog: () => Promise<void>;
  refreshDatasets: () => Promise<void>;
  pendingSimPreset: SimulationScenarioInput | null;
  setPendingSimPreset: (preset: SimulationScenarioInput | null) => void;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);

export const DatasetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [pendingSimPreset, setPendingSimPreset] = useState<SimulationScenarioInput | null>(null);

  const refreshDatasets = async () => {
    try {
      const list = await api.listDatasets();
      setDatasets(list);
      if (list.length > 0 && (activeId === null || !list.some((d) => d.id === activeId))) {
        setActiveId(list[0].id);
      }
    } catch {
      // Backend may still be starting
    }
  };

  useEffect(() => {
    refreshDatasets();
  }, []);

  const loadSampleLog = async () => {
    setLoadingSample(true);
    try {
      const ds = await api.loadSample();
      await refreshDatasets();
      setActiveId(ds.id);
    } finally {
      setLoadingSample(false);
    }
  };

  const activeDataset = datasets.find((d) => d.id === activeId) ?? null;

  return (
    <DatasetContext.Provider
      value={{
        datasets,
        activeDataset,
        setActiveDatasetId: setActiveId,
        loadingSample,
        loadSampleLog,
        refreshDatasets,
        pendingSimPreset,
        setPendingSimPreset,
      }}
    >
      {children}
    </DatasetContext.Provider>
  );
};

export function useDataset() {
  const ctx = useContext(DatasetContext);
  if (!ctx) throw new Error("useDataset must be used inside DatasetProvider");
  return ctx;
}
