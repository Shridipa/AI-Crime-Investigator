from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    balanced_accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import GroupKFold
from sklearn.naive_bayes import GaussianNB

FEATURE_COLUMNS = ("motive", "opportunity", "alibi", "witness", "corroboration")
BASELINE_WEIGHTS = {"motive": 0.15, "opportunity": 0.20, "alibi": 0.25, "witness": 0.15, "corroboration": 0.25}
MODEL_DIR = Path(__file__).parent / "models"
MODEL_PATH = MODEL_DIR / "model_bundle.joblib"


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, float(value)))


def build_feature_rows(request: Any) -> list[dict[str, float]]:
    """Build evidence-only features. Solution labels are absent from this function."""
    rows: list[dict[str, float]] = []
    for suspect in request.suspects:
        relevant_answers = [
            item for item in request.interviews
            if item.suspect_id == suspect.id and item.contradiction >= 0.15
        ]
        contradiction = (
            sum(item.contradiction for item in relevant_answers) / len(relevant_answers)
            if relevant_answers else 0.0
        )
        row: dict[str, float] = {}
        for feature in FEATURE_COLUMNS:
            related = [
                item for item in request.evidence
                if item.features.get(feature, 0.0) > 0
                and abs(item.links.get(suspect.id, 0.0)) > 0.01
            ]
            contributions = [
                item.features.get(feature, 0.0)
                * item.links.get(suspect.id, 0.0)
                * item.reliability
                for item in related
            ]
            signal = sum(contributions) / math.sqrt(max(1, len(contributions))) if contributions else 0.0

            profile = suspect.features.get(feature, 0.5)
            direction = -1.0 if feature in {"alibi", "witness"} else 1.0
            weak_prior = direction * (profile - 0.5) * 0.08
            interview_signal = 0.18 * contradiction if feature == "alibi" else (
                0.10 * contradiction if feature == "witness" else 0.0
            )
            row[feature] = _clamp(0.5 + weak_prior + 0.35 * math.tanh(signal) + interview_signal)
        rows.append(row)
    return rows


def _has_evidence(request: Any) -> bool:
    clue_signal = any(
        item.features and any(abs(item.links.get(s.id, 0.0)) >= 0.05 for s in request.suspects)
        for item in request.evidence
    )
    return clue_signal or any(item.contradiction >= 0.15 for item in request.interviews)


def _explanation(request: Any, suspect_id: str) -> str:
    raised = [item.title for item in request.evidence if item.links.get(suspect_id, 0.0) > 0.05]
    lowered = [item.title for item in request.evidence if item.links.get(suspect_id, 0.0) < -0.05]
    contradictions = [
        item.note or "A selected answer conflicts with the recorded evidence."
        for item in request.interviews
        if item.suspect_id == suspect_id and item.contradiction >= 0.15
    ]
    parts = []
    if raised:
        parts.append("Raised by: " + ", ".join(raised) + ".")
    if lowered:
        parts.append("Lowered by: " + ", ".join(lowered) + ".")
    if contradictions:
        parts.append("Interview contradictions: " + " ".join(contradictions))
    return " ".join(parts) if parts else "No direct suspect-linked evidence changed this score."


@lru_cache(maxsize=1)
def load_model_bundle() -> dict[str, Any] | None:
    if not MODEL_PATH.is_file():
        return None
    return joblib.load(MODEL_PATH)


def _shap_feature_notes(bundle: dict[str, Any], frame: pd.DataFrame) -> list[str]:
    """Return optional TreeSHAP summaries when SHAP is installed and supported."""
    try:
        import shap
        explainer = shap.TreeExplainer(bundle["model"])
        values = explainer.shap_values(frame.to_numpy())
        if isinstance(values, list):
            values = values[1] if len(values) > 1 else values[0]
        values = np.asarray(values)
        if values.ndim == 3:
            values = values[:, :, 1]
        if values.ndim != 2 or values.shape != frame.shape:
            return ["" for _ in range(len(frame))]
        notes = []
        for row in values:
            ranked = sorted(zip(FEATURE_COLUMNS, row), key=lambda item: abs(float(item[1])), reverse=True)
            positive = [name for name, value in ranked if value > 0][:2]
            negative = [name for name, value in ranked if value < 0][:2]
            pieces = []
            if positive:
                pieces.append("SHAP supports: " + ", ".join(positive))
            if negative:
                pieces.append("SHAP reduces: " + ", ".join(negative))
            notes.append("Model contribution summary: " + "; ".join(pieces) + "." if pieces else "")
        return notes
    except (ImportError, AttributeError, TypeError, ValueError, RuntimeError):
        # Evidence-name explanations remain available when optional SHAP is absent.
        return ["" for _ in range(len(frame))]


def analyze_case(request: Any) -> dict[str, Any]:
    rows = build_feature_rows(request)
    if not _has_evidence(request):
        return {
            "status": "insufficient-evidence",
            "model_name": "Not run",
            "message": "Pin suspect-linked evidence or select a specific contradictory answer before analysis.",
            "rankings": [
                {"id": s.id, "score": 0.0, "explanation": "Insufficient evidence to rank this person.", "status": "insufficient-evidence"}
                for s in request.suspects
            ],
        }

    frame = pd.DataFrame(rows, columns=list(FEATURE_COLUMNS))
    bundle = load_model_bundle()
    shap_notes = _shap_feature_notes(bundle, frame) if bundle is not None else ["" for _ in rows]
    if bundle is not None:
        estimator = bundle["model"]
        probabilities = estimator.predict_proba(frame.to_numpy())
        positive_index = list(estimator.classes_).index(1)
        scores = probabilities[:, positive_index] * 100.0
        model_name = str(bundle.get("model_name", "Trained classifier"))
        status = "trained-model"
        message = "A locally trained classifier ranked the evidence. Scores are not calibrated probabilities."
    else:
        scores = np.array([
            sum(row[key] * BASELINE_WEIGHTS[key] for key in FEATURE_COLUMNS) * 100.0
            for row in rows
        ])
        model_name = "Evidence-weighted baseline (ML training pending)"
        status = "baseline-only"
        message = "No trained model artifact exists yet. This transparent baseline is not an ML prediction."

    rankings = [
        {
            "id": suspect.id,
            "score": round(float(scores[index]), 1),
            "explanation": " ".join(part for part in (_explanation(request, suspect.id), shap_notes[index]) if part),
            "status": "ready",
        }
        for index, suspect in enumerate(request.suspects)
    ]
    rankings.sort(key=lambda item: (-item["score"], item["id"]))
    return {"status": status, "model_name": model_name, "message": message, "rankings": rankings}


def _model_candidates() -> dict[str, Any]:
    candidates: dict[str, Any] = {
        "Gaussian Naive Bayes": GaussianNB(),
        "Random Forest": RandomForestClassifier(
            n_estimators=200, min_samples_leaf=2, class_weight="balanced",
            random_state=42, n_jobs=-1,
        ),
    }
    try:
        from xgboost import XGBClassifier
        candidates["XGBoost"] = XGBClassifier(
            n_estimators=120, max_depth=3, learning_rate=0.05,
            subsample=0.9, colsample_bytree=0.9, objective="binary:logistic",
            eval_metric="logloss", tree_method="hist", random_state=42, n_jobs=1,
        )
    except ImportError:
        pass
    return candidates


def train_and_compare(dataset_path: str | Path, output_dir: str | Path = MODEL_DIR) -> dict[str, Any]:
    """Compare estimators with GroupKFold by case_id; never split one case across folds."""
    frame = pd.read_csv(Path(dataset_path))
    required = {"case_id", "suspect_id", "label", *FEATURE_COLUMNS}
    missing = sorted(required - set(frame.columns))
    if missing:
        raise ValueError("Training CSV is missing columns: " + ", ".join(missing))

    forbidden = {"culprit_id", "culpritid", "guilty", "is_guilty", "true_culprit", "solution", "solution_suspect_id"}
    leaked = sorted(forbidden.intersection(str(column).lower() for column in frame.columns))
    if leaked:
        raise ValueError("Remove solution leakage columns from features: " + ", ".join(leaked))
    if frame[list(required)].isnull().any().any():
        raise ValueError("Training data contains empty values in required columns.")
    if not set(frame["label"].unique()).issubset({0, 1}) or set(frame["label"].unique()) != {0, 1}:
        raise ValueError("label must contain both 0 and 1, and no other values.")
    if frame["case_id"].nunique() < 3:
        raise ValueError("At least three distinct case_id groups are required for grouped validation.")
    if not (frame.groupby("case_id")["label"].sum() == 1).all():
        raise ValueError("Each fictional case must have exactly one label=1 suspect.")

    features = frame.loc[:, list(FEATURE_COLUMNS)].astype(float)
    if not np.isfinite(features.to_numpy()).all() or ((features < 0) | (features > 1)).any().any():
        raise ValueError("Feature values must be finite numbers between 0 and 1.")
    labels = frame["label"].astype(int).to_numpy()
    groups = frame["case_id"].astype(str).to_numpy()
    splitter = GroupKFold(n_splits=min(5, len(set(groups))))
    results: dict[str, dict[str, float]] = {}

    for name, estimator in _model_candidates().items():
        out_of_fold = np.zeros(len(frame), dtype=float)
        for train_indices, validation_indices in splitter.split(features, labels, groups):
            if len(set(labels[train_indices])) < 2:
                raise ValueError("A training fold contains only one class; add more varied cases.")
            fitted = clone(estimator)
            fitted.fit(features.iloc[train_indices], labels[train_indices])
            positive_index = list(fitted.classes_).index(1)
            out_of_fold[validation_indices] = fitted.predict_proba(features.iloc[validation_indices])[:, positive_index]

        predicted = (out_of_fold >= 0.5).astype(int)
        case_winners = []
        for indices in frame.groupby("case_id").groups.values():
            index_list = list(indices)
            winner = index_list[int(np.argmax(out_of_fold[index_list]))]
            case_winners.append(int(labels[winner] == 1))
        results[name] = {
            "macro_f1": float(f1_score(labels, predicted, average="macro", zero_division=0)),
            "precision": float(precision_score(labels, predicted, zero_division=0)),
            "recall": float(recall_score(labels, predicted, zero_division=0)),
            "balanced_accuracy": float(balanced_accuracy_score(labels, predicted)),
            "roc_auc": float(roc_auc_score(labels, out_of_fold)),
            "top1_case_accuracy": float(np.mean(case_winners)),
        }

    candidates = _model_candidates()
    selected_name = max(
        results,
        key=lambda name: (
            results[name]["macro_f1"],
            results[name]["top1_case_accuracy"],
            results[name]["roc_auc"],
        ),
    )
    selected_model = clone(candidates[selected_name])
    selected_model.fit(features, labels)
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "model": selected_model, "model_name": selected_name,
            "feature_columns": list(FEATURE_COLUMNS), "metrics": results[selected_name],
            "case_count": int(frame["case_id"].nunique()), "row_count": len(frame),
        },
        output / "model_bundle.joblib",
    )
    report = {
        "selected_model": selected_name,
        "case_count": int(frame["case_id"].nunique()),
        "row_count": int(len(frame)),
        "validation": "GroupKFold by case_id",
        "models": results,
        "warning": "Synthetic or tiny datasets do not demonstrate real-world crime prediction performance.",
    }
    (output / "model_comparison.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    load_model_bundle.cache_clear()
    return report
