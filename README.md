# CASEFILE 09 — The Ashcombe Murder

A playable fictional detective thriller built with React, TypeScript, Vite and an offline machine-learning prototype.

## Run locally

```bash
npm install
npm run dev
```

The core case does not require a Gemini key or paid API.

## Play loop

1. Read the incident briefing.
2. Inspect eight crime-scene hotspots and collect clues.
3. Interview three suspects and unlock additional statements.
4. Pin evidence to your case board.
5. Run suspect analysis and submit a final accusation.

The authored story has a fixed solution (Leon Vale). Model ranking is advisory and does not determine the culprit.

## ML prototype and limitations

`src/game/ml.ts` trains a Gaussian Naive Bayes classifier in-browser from 420 seeded, generated fictional records. It scores five evidence-derived features. The culprit label is used only to train the synthetic records and is never supplied to inference.

This is an educational prototype, **not a validated forensic model**. The synthetic records are simplistic and do not represent real crime data. Scores are not calibrated real-world probabilities and must not be interpreted as evidence of guilt.

## Next milestones

- Persist progress and case history with SQLite.
- Add graph-based evidence links and timeline reconstruction.
- Test clue gating, interview state, feature extraction, deterministic inference and verdict handling.
- Add more authored cases with consistent clue-to-solution logic.
- Replace the illustrative scene art with commissioned artwork and optional sound design.
