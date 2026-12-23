from __future__ import annotations

import asyncio

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app import AnalysisRequest, app
from backend.assistant import review_interviews
from backend.ml import build_feature_rows, train_and_compare

client = TestClient(app)


def base_payload() -> dict:
    return {
        "case_id": "fictional-case-01",
        "suspects": [
            {"id": "suspect-a", "name": "Alex", "features": {"motive": 0.7, "opportunity": 0.8, "alibi": 0.2, "witness": 0.3, "corroboration": 0.8}},
            {"id": "suspect-b", "name": "Blair", "features": {"motive": 0.3, "opportunity": 0.2, "alibi": 0.9, "witness": 0.8, "corroboration": 0.2}},
        ],
        "evidence": [
            {"id": "clue-1", "title": "Verified access record", "description": "A timestamped record places Alex near the restricted room.", "features": {"opportunity": 0.9, "corroboration": 0.8}, "links": {"suspect-a": 0.9, "suspect-b": -0.5}, "reliability": 0.95}
        ],
        "interviews": [],
    }


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_inference_contract_rejects_story_solution_fields() -> None:
    payload = base_payload()
    payload["culprit_id"] = "suspect-a"
    with pytest.raises(ValidationError):
        AnalysisRequest.model_validate(payload)


def test_no_evidence_returns_insufficient_evidence() -> None:
    payload = base_payload()
    payload["evidence"] = []
    result = client.post("/api/v1/analyze", json=payload).json()
    assert result["status"] == "insufficient-evidence"
    assert all(row["score"] == 0 for row in result["rankings"])


def test_evidence_baseline_uses_only_submitted_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    from backend import ml
    monkeypatch.setattr(ml, "load_model_bundle", lambda: None)
    response = client.post("/api/v1/analyze", json=base_payload())
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "baseline-only"
    assert result["rankings"][0]["id"] == "suspect-a"
    assert "Verified access record" in result["rankings"][0]["explanation"]


def test_interview_count_alone_does_not_change_feature_row() -> None:
    payload = base_payload()
    original = build_feature_rows(AnalysisRequest.model_validate(payload))
    payload["interviews"] = [
        {"suspect_id": "suspect-a", "contradiction": 0.1, "note": "Neutral answer."}
        for _ in range(5)
    ]
    repeated_neutral = build_feature_rows(AnalysisRequest.model_validate(payload))
    assert original == repeated_neutral


def test_repeating_the_same_contradiction_does_not_inflate_its_weight() -> None:
    payload = base_payload()
    payload["interviews"] = [
        {"suspect_id": "suspect-a", "contradiction": 0.8, "note": "Timeline conflict."}
    ]
    one = build_feature_rows(AnalysisRequest.model_validate(payload))
    payload["interviews"].append(
        {"suspect_id": "suspect-a", "contradiction": 0.8, "note": "Same conflict repeated."}
    )
    two = build_feature_rows(AnalysisRequest.model_validate(payload))
    assert one == two


def test_assistant_has_honest_offline_mode(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OLLAMA_BASE_URL", raising=False)
    monkeypatch.delenv("OLLAMA_MODEL", raising=False)
    result = asyncio.run(review_interviews(
        {
            "case_id": "case-1",
            "evidence_titles": [],
            "interviews": [
                {"suspect_id": "suspect-a", "suspect_name": "Alex", "question": "Where were you?", "answer": "At home.", "contradiction": 0.8, "note": "Access log conflicts with the statement."}
            ],
        }
    ))
    assert result["mode"] == "offline-structured"
    assert result["follow_up_questions"]
    assert "does not interpret free text" in result["summary"]


def test_training_compares_models_with_case_grouped_validation(tmp_path) -> None:
    rows = []
    for case_index in range(4):
        for suspect_index in range(3):
            positive = suspect_index == case_index % 3
            rows.append({
                "case_id": f"case-{case_index}",
                "suspect_id": f"suspect-{suspect_index}",
                "motive": 0.85 if positive else 0.25 + suspect_index * 0.05,
                "opportunity": 0.8 if positive else 0.2 + suspect_index * 0.08,
                "alibi": 0.9 if positive else 0.15 + suspect_index * 0.04,
                "witness": 0.75 if positive else 0.2,
                "corroboration": 0.9 if positive else 0.1,
                "label": int(positive),
            })
    data_path = tmp_path / "training.csv"
    pd.DataFrame(rows).to_csv(data_path, index=False)
    output = tmp_path / "models"

    report = train_and_compare(data_path, output)

    assert report["validation"] == "GroupKFold by case_id"
    assert report["case_count"] == 4
    assert {"Gaussian Naive Bayes", "Random Forest", "XGBoost"}.issubset(report["models"])
    assert (output / "model_bundle.joblib").is_file()
    assert (output / "model_comparison.json").is_file()


def test_training_rejects_solution_leakage_column(tmp_path) -> None:
    rows = []
    for case_index in range(3):
        for suspect_index in range(2):
            rows.append({
                "case_id": f"case-{case_index}",
                "suspect_id": f"suspect-{suspect_index}",
                "motive": 0.5,
                "opportunity": 0.5,
                "alibi": 0.5,
                "witness": 0.5,
                "corroboration": 0.5,
                "label": int(suspect_index == 0),
                "guilty": suspect_index == 0,
            })
    data_path = tmp_path / "leaky.csv"
    pd.DataFrame(rows).to_csv(data_path, index=False)
    with pytest.raises(ValueError, match="solution leakage"):
        train_and_compare(data_path, tmp_path / "models")
