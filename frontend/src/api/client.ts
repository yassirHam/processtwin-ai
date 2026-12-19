const API_BASE = import.meta.env.VITE_API_URL || "";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: options?.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export interface DatasetSummary {
  id: number;
  name: string;
  filename: string;
  row_count: number;
  case_count: number;
  sla_threshold_hours: number;
  created_at: string;
}

export interface OverviewResponse {
  total_cases: number;
  total_events: number;
  avg_cycle_time_hours: number;
  median_cycle_time_hours: number;
  sla_breach_rate_pct: number;
  rework_rate_pct: number;
  maverick_rate_pct: number;
  total_process_cost: number;
  sla_threshold_hours: number;
  monthly_trend: Array<{
    month: string;
    cases: number;
    avg_cycle_hours: number;
    sla_breach_pct: number;
  }>;
  top_bottleneck: {
    activity: string;
    bottleneck_score: number;
    avg_wait_hrs: number;
    total_wait_hrs: number;
    resource_count: number;
    frequency: number;
  } | null;
}

export interface ProcessMapNode {
  id: string;
  label: string;
  frequency: number;
  unique_cases: number;
  avg_service_time_hrs: number;
  median_wait_hrs: number;
  total_wait_hrs: number;
  total_cost: number;
  resource_count: number;
  bottleneck_score: number;
  is_bottleneck: boolean;
  position: { x: number; y: number };
}

export interface ProcessMapEdge {
  id: string;
  source: string;
  target: string;
  frequency: number;
  avg_waiting_time_hrs: number;
  median_waiting_time_hrs: number;
  is_rework_loop: boolean;
  bottleneck_severity: number;
}

export interface ProcessMapResponse {
  nodes: ProcessMapNode[];
  edges: ProcessMapEdge[];
  bottlenecks: Array<{
    activity: string;
    bottleneck_score: number;
    avg_wait_hrs: number;
    total_wait_hrs: number;
    resource_count: number;
    frequency: number;
  }>;
  rework_loops: ProcessMapEdge[];
}

export interface VariantsResponse {
  variants: Array<{
    rank: number;
    path: string[];
    case_count: number;
    share_pct: number;
    avg_duration_hrs: number;
    is_happy_path: boolean;
    deviations: string[];
  }>;
  resources: Array<{
    resource: string;
    primary_activity: string;
    event_count: number;
    avg_handling_hrs: number;
    total_cost: number;
    bottleneck_share_pct: number;
  }>;
}

export interface ConformanceResponse {
  reference_model: string[];
  overall_fitness_pct: number;
  conformant_cases: number;
  non_conformant_cases: number;
  conformant_rate_pct: number;
  conformant_avg_cycle_hrs: number;
  violation_breakdown: Array<{
    violation: string;
    case_count: number;
    share_pct: number;
    avg_cycle_hrs: number;
    delta_vs_conformant_hrs: number;
  }>;
  supplier_latency: Array<{
    supplier: string;
    case_count: number;
    avg_goods_receipt_hrs: number;
    median_goods_receipt_hrs: number;
    p95_goods_receipt_hrs: number;
    avg_cycle_hrs: number;
    sla_breach_pct: number;
    rework_pct: number;
    is_slow_supplier: boolean;
  }>;
}

export interface ModelDiagnostics {
  validation?: {
    train_orders: number;
    test_orders: number;
    chronological: { train_orders: number; test_orders: number; purged_orders: number; roc_auc: number; mae_hours: number } | null;
  };
  cv_stability: {
    folds: number;
    roc_auc_mean: number;
    roc_auc_std: number;
    f1_mean: number;
    f1_std: number;
    mae_mean: number;
    mae_std: number;
  };
  supplier_breakdown: Array<{
    segment: string;
    sample_count: number;
    actual_breach_pct: number;
    predicted_breach_pct: number;
    calibration_gap_pts: number;
    avg_pred_remaining_hrs: number;
  }>;
  department_breakdown: Array<{
    segment: string;
    sample_count: number;
    actual_breach_pct: number;
    predicted_breach_pct: number;
    calibration_gap_pts: number;
    avg_pred_remaining_hrs: number;
  }>;
  drift: {
    drift_score: number;
    status: "stable" | "moderate_drift" | "retrain_recommended";
    retrain_recommended: boolean;
    signals: string[];
  };
}

export interface PredictionsResponse {
  metrics: {
    mae_hours: number;
    rmse_hours: number;
    r2_score: number;
    roc_auc: number;
    f1_score: number;
    trained_at: string;
  };
  feature_importances: Array<{ feature: string; importance: number }>;
  cases: Array<{
    case_id: string;
    current_activity: string;
    elapsed_hours: number;
    po_amount: number;
    department: string;
    supplier: string;
    predicted_remaining_hrs: number;
    breach_prob: number;
    risk_tier: "High" | "Medium" | "Low";
    drivers: string[];
  }>;
  diagnostics?: ModelDiagnostics;
}

export interface SimulationScenarioInput {
  scenario_name: string;
  resource_capacities?: Record<string, number>;
  auto_approve_threshold?: number;
  rework_reduction_pct?: number;
  speedup_activity?: string | null;
  speedup_pct?: number;
  demand_surge_pct?: number;
  num_cases?: number;
}

export interface SimulationKpis {
  avg_cycle_hrs: number;
  p90_cycle_hrs: number;
  throughput_per_month: number;
  sla_compliance_pct: number;
  avg_case_cost: number;
  wait_by_activity: Record<string, number>;
  utilization_by_activity: Record<string, number>;
}

export interface SimulationResponse {
  simulation_run_id: number;
  scenario_name: string;
  calibration: {
    historical_avg_cycle_hrs: number;
    simulated_baseline_cycle_hrs: number;
    calibration_accuracy_pct: number;
    baseline_capacities: Record<string, number>;
  };
  baseline: SimulationKpis;
  simulated: SimulationKpis;
  monte_carlo?: {
    replications: number;
    cycle_time_ci95_hrs?: [number, number];
    sla_compliance_ci95_pct?: [number, number];
    baseline_cycle_min_hrs: number;
    baseline_cycle_max_hrs: number;
    cycle_time_min_hrs: number;
    cycle_time_median_hrs: number;
    cycle_time_max_hrs: number;
    cycle_time_std_hrs: number;
    sla_compliance_min_pct: number;
    sla_compliance_median_pct: number;
    sla_compliance_max_pct: number;
  };
  delta: {
    cycle_time_pct: number;
    throughput_pct: number;
    sla_compliance_pts: number;
    gross_annual_savings_mad: number;
    intervention_cost_mad: number;
    net_annual_impact_mad: number;
    payback_months: number;
  };
}

export interface AdvisorResponse {
  provider: string;
  executive_summary: string;
  markdown_report?: string;
  root_causes: Array<{ rank: number; title: string; evidence: string; impact: string }>;
  recommendations: Array<{
    id: string;
    title: string;
    target_step: string;
    description: string;
    expected_cycle_reduction_pct: number;
    effort: string;
    simpy_parameters: SimulationScenarioInput;
  }>;
  risk_notes: string[];
}

export interface PipelineTaskBlueprint {
  task_id: string;
  label: string;
  layer: "bronze" | "silver" | "gold";
  description: string;
  upstream: string[];
  position: { x: number; y: number };
}

export interface PipelineStatusResponse {
  dataset_id: number;
  storage_backend: string;
  minio_console_url: string | null;
  airflow_url: string;
  dag_blueprint: PipelineTaskBlueprint[];
  layers: {
    bronze: Array<{ file: string; bytes: number }>;
    silver: Array<{ file: string; bytes: number }>;
    gold: Array<{ file: string; bytes: number }>;
  };
}

export interface PipelineRunResponse {
  dataset_id: number;
  architecture: string;
  total_duration_ms: number;
  execution_order: string[];
  tasks: Array<{
    task_id: string;
    layer: "bronze" | "silver" | "gold";
    description: string;
    upstream: string[];
    status: string;
    duration_ms: number;
    output: Record<string, unknown>;
  }>;
}

export const api = {
  listDatasets: () => request<DatasetSummary[]>("/api/datasets", { signal: AbortSignal.timeout(15000) }),
  loadSample: () => request<DatasetSummary>("/api/datasets/load-sample", { method: "POST" }),
  uploadDataset: (formData: FormData) =>
    request<DatasetSummary>("/api/datasets/upload", { method: "POST", body: formData }),
  getOverview: (id: number) => request<OverviewResponse>(`/api/datasets/${id}/overview`, { signal: AbortSignal.timeout(30000) }),
  getProcessMap: (id: number) => request<ProcessMapResponse>(`/api/datasets/${id}/process-map`),
  getVariants: (id: number) => request<VariantsResponse>(`/api/datasets/${id}/variants`),
  getConformance: (id: number) => request<ConformanceResponse>(`/api/datasets/${id}/conformance`),
  trainModels: (id: number) => request<any>(`/api/datasets/${id}/ml/train`, { method: "POST" }),
  getPredictions: (id: number) => request<PredictionsResponse>(`/api/datasets/${id}/ml/predictions`),
  predictCase: (id: number, body: Record<string, unknown>) =>
    request<any>(`/api/datasets/${id}/ml/predict-case`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  runSimulation: (id: number, body: SimulationScenarioInput) =>
    request<SimulationResponse>(`/api/datasets/${id}/simulate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listSimulations: (id: number) => request<any[]>(`/api/datasets/${id}/simulations`),
  generateAdvisor: (id: number, simulationRunId?: number) =>
    request<AdvisorResponse>(`/api/datasets/${id}/advisor/generate`, {
      method: "POST",
      body: JSON.stringify({ simulation_run_id: simulationRunId ?? null }),
    }),
  exportReport: (id: number) => request<any>(`/api/datasets/${id}/export-report`),
  getPipelineStatus: (id: number) => request<PipelineStatusResponse>(`/api/datasets/${id}/pipeline/status`),
  runPipeline: (id: number) =>
    request<PipelineRunResponse>(`/api/datasets/${id}/pipeline/run`, { method: "POST" }),
};
