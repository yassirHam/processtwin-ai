import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { api, DatasetSummary, SimulationScenarioInput } from "../api/client";

interface DatasetContextValue {
  datasets: DatasetSummary[];
  initializing: boolean;
  datasetError: string | null;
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

  const [initializing, setInitializing] = useState(true);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const request = useRef(0);

  const refreshDatasets = async () => {
    const id = ++request.current;
    setDatasetError(null);
    if (datasetError && !datasets.length) setInitializing(true);
    try {
      const list = await api.listDatasets();
      if (id !== request.current) return;
      setDatasets(list);
      setActiveId(current => list.some(d => d.id === current) ? current : list[0]?.id ?? null);
    } catch {
      if (id === request.current) setDatasetError("Couldn’t reach the event logs. Check the API connection and try again.");
    } finally {
      if (id === request.current) setInitializing(false);
    }
  };

  useEffect(() => {
    void refreshDatasets();
    return () => { request.current++; };
  }, []);

  const loadSampleLog = async () => {
    setLoadingSample(true);
    setDatasetError(null);
    try {
      const ds = await api.loadSample();
      setDatasets(current => [ds, ...current.filter(d => d.id !== ds.id)]);
      setActiveId(ds.id);
    } catch {
      setDatasetError("Couldn’t load the sample. Check the API connection and try again.");
    } finally {
      setLoadingSample(false);
    }
  };

  const activeDataset = datasets.find((d) => d.id === activeId) ?? null;

  return (
    <DatasetContext.Provider
      value={{
        datasets,
        initializing,
        datasetError,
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
