from __future__ import annotations

import json
import os
from typing import Any

import httpx


def _offline_review(payload: dict[str, Any]) -> dict[str, Any]:
    interviews = payload.get("interviews", [])
    claims = [
        {
            "suspect_id": item.get("suspect_id"),
            "suspect_name": item.get("suspect_name"),
            "question": item.get("question"),
            "claim": item.get("answer"),
        }
        for item in interviews
    ]
    questions: list[str] = []
    for item in interviews:
        if float(item.get("contradiction", 0.0)) >= 0.15:
            name = item.get("suspect_name") or "the witness"
            questions.append("Which independent timestamped record can verify " + name + "'s account?")
    if not payload.get("evidence_titles"):
        questions.append("What physical, digital or documentary source can independently establish the timeline?")
    if not questions:
        questions.append("What independent source could corroborate this statement without relying on another witness?")
    return {
        "mode": "offline-structured",
        "summary": "Offline review of structured notes. This mode does not interpret free text with a language model and does not infer guilt.",
        "claims": claims,
        "inconsistencies": [
            item.get("note") for item in interviews
            if float(item.get("contradiction", 0.0)) >= 0.15 and item.get("note")
        ],
        "follow_up_questions": list(dict.fromkeys(questions)),
    }


async def review_interviews(payload: dict[str, Any]) -> dict[str, Any]:
    """Use a local Ollama model when configured; otherwise return an honest offline review."""
    base_url = os.getenv("OLLAMA_BASE_URL", "").rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "").strip()
    if not base_url or not model:
        return _offline_review(payload)

    prompt = (
        "You are an evidence-review assistant for a fictional detective game. Use only the supplied notes. "
        "Extract claims, flag direct inconsistencies, and suggest neutral follow-up questions. Never identify "
        "a culprit, infer guilt, invent evidence, or treat an allegation as fact. Return JSON with keys summary, "
        "claims (array), inconsistencies (array), follow_up_questions (array). Every claim must retain its "
        "suspect_id and be traceable to a supplied answer.\n\n"
        + json.dumps(payload, ensure_ascii=False)
    )
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                base_url + "/api/chat",
                json={
                    "model": model, "stream": False, "format": "json",
                    "messages": [{"role": "user", "content": prompt}],
                },
            )
            response.raise_for_status()
        content = response.json()["message"]["content"]
        result = json.loads(content)
        required = {"summary", "claims", "inconsistencies", "follow_up_questions"}
        if not required.issubset(result):
            raise ValueError("Local model returned incomplete structured output.")
        return {
            "mode": "local-ollama",
            "summary": str(result["summary"]),
            "claims": result["claims"],
            "inconsistencies": result["inconsistencies"],
            "follow_up_questions": result["follow_up_questions"],
        }
    except (httpx.HTTPError, KeyError, TypeError, ValueError, json.JSONDecodeError):
        fallback = _offline_review(payload)
        fallback["mode"] = "offline-fallback"
        fallback["summary"] = "The local language model was unavailable or returned invalid output. An offline review is shown instead."
        return fallback
