# CASEFILE COLLECTION — Evidence Intelligence

A fictional, three-case detective anthology with a React investigation interface and a Python-first ML/AI backend.

## Architecture

- React, TypeScript and Vite own the game screens, authored story content and saved investigation state.
- FastAPI owns evidence feature engineering, model training, model comparison, inference and the AI-assistant endpoint.
- The ML training pipeline compares Gaussian Naive Bayes, Random Forest and XGBoost using GroupKFold by case ID. A winning model is saved only after reviewed training data is supplied.
- An optional local Ollama integration reviews interview claims and suggests neutral follow-up questions. Without Ollama, the service identifies its limited offline structured mode.
- Explanations cite the selected clue titles that raised or lowered each suspect's score.

## Run locally

Install the dependencies once:

```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
python -m pip install -e "backend[dev,advanced]"
npm install
```

Then start both services together from the repository root:

```bash
python dev.py
```

The launcher starts FastAPI first, waits until http://127.0.0.1:8000/health returns HTTP 200, and only then starts Vite. Press Ctrl+C to stop both processes. Open the Vite URL shown in the terminal. API documentation is at http://127.0.0.1:8000/docs.

If you prefer separate terminals, run `uvicorn backend.app:app --reload --port 8000` in one and `npm run dev` in the other. The frontend's default API address is http://127.0.0.1:8000; override it with VITE_API_BASE_URL only if your backend uses a different address.

## Train and compare models

Prepare backend/data/training.csv using backend/data/training_template.csv as the schema, then run from the repository root:

\`\`\`bash
python -m backend.train --data backend/data/training.csv
\`\`\`

Training rows represent a suspect in a fictional case. The label is used only during offline training; the inference API rejects culprit_id and guilty fields. Validation holds out whole case IDs.

Until adequate, reviewed data is available, the API uses a transparent evidence-weighted baseline and explicitly labels it as not being an ML prediction. Model scores are not calibrated probabilities.

## Evidence needed

The most useful input is a structured evidence ledger, not only a story paragraph. For each clue, collect:

1. **Identity and provenance:** evidence ID, case ID, clue type, discovery location, collection time, collector/source and chain-of-custody status.
2. **Observed facts:** what was directly observed or measured, original timestamp/time zone, device or instrument used, and uncertainty/quality notes. Keep observations separate from interpretations.
3. **Reliability:** source reliability, contamination or tampering concerns, independent verification and how it was verified.
4. **Suspect relationship:** suspect ID, whether the clue implicates/exonerates/is neutral, strength from 0–1, affected feature (motive, opportunity, alibi, witness or corroboration), and rationale.
5. **Timeline:** event time or interval, source of the time, clock drift/uncertainty, location and independent corroboration.
6. **Witness/interview records:** exact statement, speaker, question, interview time, claimed event time, confidence, inconsistencies and independent records that could verify the claim.
7. **Training labels:** for fictional training cases only, the known solution label for each suspect. Keep labels in the offline training CSV, never in inference requests.

For meaningful model training, we need many varied, independent fictional cases—not just the three existing stories. Each case needs several suspects, one known solution, supporting and exculpatory evidence, misleading clues and independently annotated feature values. Three stories are sufficient for functional tests, not for a credible trained classifier.

## Current stories

- Case 09 — The Ashcombe Murder
- Case 14 — Blackwater Protocol
- Last Train to Vesper

The authored stories, suspect names and endings remain in the frontend. The Python model receives only submitted suspects, selected evidence and interview contradiction signals.

## Scope and safety

This is a fictional game and ML engineering demonstration, not real-world suspect assessment, policing or forensic decision-making. Do not upload real personal/criminal records, identifying information or private statements. Real-world data would require lawful authority, consent, privacy review and domain-expert oversight.
