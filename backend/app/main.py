from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import advisor, datasets, mining, pipeline, predictions, simulation
from app.core.database import Base, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="ProcessTwin AI API",
    version="0.7.0",
    description="Intelligent Business Process Optimization Platform — Process Mining, Predictive ML, and SimPy Digital Twin.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(datasets.router)
app.include_router(mining.router)
app.include_router(predictions.router)
app.include_router(simulation.router)
app.include_router(advisor.router)
app.include_router(pipeline.router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "processtwin-ai"}
