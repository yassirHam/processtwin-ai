# ProcessTwin AI

**ProcessTwin AI** is an enterprise Purchase-to-Pay (P2P) process optimization platform unifying a Bronze--Silver--Gold Medallion Lakehouse, Empirical Process Mining & Conformance Checking, Prefix-Based Predictive Delay Monitoring (XGBoost), a Log-Calibrated Discrete-Event Digital Twin (SimPy), and a Structured Markdown Executive Advisor.

**Team (Équipe 11 — ENSAH TDIA3):** Yassir HAMRI · Jalal GRINI · Amine ESSAOUIQUI · Amal DADDA AMAMI

---

## Architecture

- **Data Ingestion & Medallion Lakehouse (`backend/app/services/ingestion.py`, `dag_pipeline.py`, `airflow/`):**
  - Deterministic 1,500-case (12,520-event) P2P benchmark (`data/generate_procurement_log.py`) plus custom CSV and IEEE 1849-2016 XES 2.0 XML upload.
  - Strict ISO-8601 UTC (`UTC+00:00`) Silver normalization, automated data-quality gate, MinIO S3 bucket mirroring (`bronze`, `silver`, `gold`), and Apache Airflow DAG (`processtwin_medallion_p2p`).
- **Process Mining & Conformance (`backend/app/services/process_mining.py`):**
  - Directly-Follows Graph (DFG) discovery, resource-weighted controllable bottleneck scoring, backward rework-loop detection, token-replay conformance fitness, and per-supplier transit latency decomposition.
- **Predictive Analytics (`backend/app/services/ml_predictor.py`):**
  - In-flight prefix `XGBClassifier` (SLA breach risk) and `XGBRegressor` (remaining cycle time) with order-level holdout, five grouped folds, a separate chronological test, supplier/department calibration breakdowns, and live drift monitoring.
- **Digital Twin & Executive Advisor (`backend/app/services/digital_twin.py`, `llm_advisor.py`):**
  - Log-calibrated 5-replication Monte Carlo SimPy simulator with 95% intervals for simulated means, estimated first-year value and payback and +60% demand surge stress tests.
  - Structured Markdown executive advisor supporting Google Gemini, OpenAI, and deterministic offline fallback.
- **Frontend Workbench (`frontend/`):**
  - WebGL 3D landing page (`/`) and interactive operational workbench (`/overview`, `/process-map`, `/predictions`, `/digital-twin`, `/advisor`, `/pipeline`, `/datasets`).

---

## Quick Start

### Docker Compose (Recommended)
```bash
# Core stack (PostgreSQL 16 + MinIO S3 :9001 + FastAPI :8000 + Frontend :5173)
docker compose up --build -d

# Full stack including Apache Airflow (:8080)
docker compose --profile orchestration up --build -d
```

### Local Development
```bash
# Backend
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt
.venv/Scripts/uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev
```

### Tests
```bash
backend/.venv/Scripts/pytest backend/tests -v
```


## Team 11 defense

The [rehearsal script](docs/ProcessTwin_AI_Equipe11_15min.md) and [live demo guide](docs/DEMO_GUIDE_EQUIPE11.md) share a single 15-minute clock. Each person has 2:15 of slides and one 90-second demo. Use the [current benchmarks](docs/BENCHMARKS.md) for model and scenario results. The older tracked team report predates order-level validation.
