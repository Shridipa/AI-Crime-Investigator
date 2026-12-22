# CASEFILE COLLECTION

A three-case, playable fictional detective anthology built with React, TypeScript and Vite. Investigate scenes, interview suspects, pin evidence, and use a local machine-learning prototype to compare suspect/evidence fit.

## Cases

- **Case 09 — The Ashcombe Murder:** a locked gallery, a missing ledger and a disputed alibi.
- **Case 14 — Blackwater Protocol:** an isolated coastal mystery.
- **Last Train to Vesper:** a railway mystery with a tightly constrained timeline.

Each case has an authored story solution. The model receives selected evidence and interview signals, not the culprit identifier. The player's final accusation is checked against the story solution separately from model scoring.

## Requirements

- Node.js 20 or newer
- npm

## Run locally

```bash
npm install
npm run dev
```

The current development script starts the Express/Vite server in `server.ts`. The browser-based case investigation and ML prototype do not require a Gemini API key. Optional server-side Gemini functionality is disabled when `GEMINI_API_KEY` is not configured.

## Verification

```bash
npm run lint
npm test
npm run build
```

## Gameplay

1. Read the case briefing.
2. Search the scene and reveal evidence.
3. Interview the three persons of interest.
4. Pin at least two discovered clues to the evidence board.
5. Run the local model and review its evidence-linked explanations.
6. Submit your own accusation and review the key clues found and missed.

Investigation progress is saved in browser localStorage. Resetting the case starts a fresh investigation.

## Machine-learning limitations

`src/game/ml.ts` implements a Gaussian Naive Bayes-style prototype trained on seeded synthetic fictional records. Its rankings are investigative hints for this game only. They are not calibrated probabilities, forensic conclusions, or validated real-world crime predictions. Synthetic data does not represent real criminal behaviour.

## Project structure

- `src/App.tsx` — application flow and screen composition.
- `src/game/types.ts` — shared case and gameplay types.
- `src/game/caseData.ts` — authored case content.
- `src/game/ml.ts` — local evidence-linked model.
- `src/game/ml.test.ts` — model regression tests.
- `src/index.css` — application styling.
- `server.ts` — Express/Vite development and optional API server.

## Security and data

No real-world personal or criminal data is used by the fictional case model. Browser investigation state is stored locally in the current browser profile; clearing site data removes saved progress.
