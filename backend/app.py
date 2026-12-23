from __future__ import annotations

import os
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

from backend.assistant import review_interviews
from backend.ml import analyze_case, load_model_bundle

FeatureName = Literal["motive", "opportunity", "alibi", "witness", "corroboration"]
Probability = Annotated[float, Field(ge=0.0, le=1.0)]
SignedSignal = Annotated[float, Field(ge=-1.0, le=1.0)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SuspectInput(StrictModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=160)
    features: dict[FeatureName, Probability]


class EvidenceInput(StrictModel):
    id: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=3000)
    features: dict[FeatureName, Probability] = Field(default_factory=dict)
    links: dict[str, SignedSignal] = Field(default_factory=dict)
    reliability: Probability = 0.8


class InterviewInput(StrictModel):
    suspect_id: str = Field(min_length=1, max_length=80)
    contradiction: Probability = 0.0
    note: str = Field(default="", max_length=1200)


class AnalysisRequest(StrictModel):
    case_id: str = Field(min_length=1, max_length=100)
    suspects: list[SuspectInput] = Field(min_length=2, max_length=20)
    evidence: list[EvidenceInput] = Field(default_factory=list, max_length=100)
    interviews: list[InterviewInput] = Field(default_factory=list, max_length=100)


class AssistantInterview(StrictModel):
    suspect_id: str
    suspect_name: str = ""
    question: str = ""
    answer: str = ""
    contradiction: Probability = 0.0
    note: str = ""


class AssistantReviewRequest(StrictModel):
    case_id: str
    evidence_titles: list[str] = Field(default_factory=list, max_length=100)
    interviews: list[AssistantInterview] = Field(default_factory=list, max_length=100)


app = FastAPI(
    title="Casefile Evidence Intelligence API",
    version="0.1.0",
    description="Local Python ML and evidence-review services for a fictional detective game.",
)
origins = [
    item.strip()
    for item in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if item.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "casefile-python-backend"}


@app.get("/api/v1/status")
def service_status() -> dict[str, object]:
    bundle = load_model_bundle()
    return {
        "api": "ready",
        "trained_model_available": bundle is not None,
        "active_model": bundle.get("model_name") if bundle else None,
        "assistant_mode": "local-ollama" if os.getenv("OLLAMA_BASE_URL") and os.getenv("OLLAMA_MODEL") else "offline-structured",
    }


@app.post("/api/v1/analyze")
def analyze(request: AnalysisRequest) -> dict[str, object]:
    suspect_ids = {suspect.id for suspect in request.suspects}
    if len(suspect_ids) != len(request.suspects):
        raise HTTPException(status_code=422, detail="Suspect IDs must be unique.")
    unknown_links = {
        suspect_id for evidence in request.evidence for suspect_id in evidence.links
        if suspect_id not in suspect_ids
    }
    unknown_interviews = {item.suspect_id for item in request.interviews if item.suspect_id not in suspect_ids}
    if unknown_links or unknown_interviews:
        raise HTTPException(status_code=422, detail="Evidence and interviews must reference submitted suspects.")
    return analyze_case(request)


@app.post("/api/v1/assistant/review")
async def assistant_review(request: AssistantReviewRequest) -> dict[str, object]:
    return await review_interviews(request.model_dump())
