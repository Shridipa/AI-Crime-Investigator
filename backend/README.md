# Python backend

React remains the detective-game interface. Python owns evidence feature engineering, model training and comparison, inference, and the optional local language-model assistant.

## Run locally

From the repository root:

\`\`\`bash
python -m venv .venv
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -e "backend[dev,advanced]"
uvicorn backend.app:app --reload --port 8000
\`\`\`

Health check: http://127.0.0.1:8000/health
Interactive API docs: http://127.0.0.1:8000/docs

In a second terminal, run the React game with npm install and npm run dev. Set VITE_API_BASE_URL in the root .env only when the Python API is not at http://127.0.0.1:8000.

## Model comparison

Prepare backend/data/training.csv using backend/data/training_template.csv, then run:

\`\`\`bash
python -m backend.train --data backend/data/training.csv
\`\`\`

The trainer compares Gaussian Naive Bayes (baseline), Random Forest and XGBoost. XGBoost is included when the advanced extra is installed. It uses GroupKFold by case_id, selects by macro-F1 with case-level top-1 accuracy and ROC-AUC as tie-breakers, then writes a model bundle and comparison report to backend/models.

Install pip install -e "backend[explainability]" for the optional SHAP dependency. Raw model scores are not calibrated probabilities.

## API

- GET /health — service readiness.
- GET /api/v1/status — trained model availability and assistant mode.
- POST /api/v1/analyze — suspects, selected evidence and selected interview contradictions. Extra fields such as culprit_id and guilty are rejected.
- POST /api/v1/assistant/review — structured claim review and neutral follow-up questions. It uses Ollama only when OLLAMA_BASE_URL and OLLAMA_MODEL are configured; otherwise it clearly identifies its offline structured mode.

Until reviewed training data is available, the analysis endpoint uses a transparent evidence-weighted baseline and labels it as such. It does not claim that Random Forest or XGBoost has already been trained.

## Scope

All current cases are fictional. This is a game and ML-engineering demonstration, not real-world suspect assessment, policing or forensic decision-making. Do not train on or submit real personal/criminal records without legal authority, consent, privacy review and relevant domain expertise.
