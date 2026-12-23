import type { Clue, Game, InterviewPrompt } from "./types";

export type SuspectScore = {
  id: string;
  score: number;
  explanation: string;
  status: "ready" | "insufficient-evidence";
};

export type AnalysisResponse = {
  status: "insufficient-evidence" | "baseline-only" | "trained-model";
  model_name: string;
  message: string;
  rankings: SuspectScore[];
};

type AnalysisPayload = {
  case_id: string;
  suspects: Array<{
    id: string;
    name: string;
    features: Game["suspects"][number]["features"];
  }>;
  evidence: Array<{
    id: string;
    title: string;
    description: string;
    features: Clue["features"];
    links: Clue["links"];
  }>;
  interviews: Array<{ suspect_id: string; contradiction: number; note: string }>;
};

const API_BASE =
  (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL ??
  "http://127.0.0.1:8000";

function buildApiUrl(path: string): string {
  let base = API_BASE;
  while (base.endsWith("/")) base = base.slice(0, -1);
  return `${base}${path}`;
}

async function requestPythonApi<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach the Python backend. Start it with `python dev.py` or configure VITE_API_BASE_URL.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const detail = payload && typeof payload.detail === "string"
      ? payload.detail
      : "Python service returned an error.";
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export function buildAnalysisPayload(
  game: Game,
  selectedClues: Clue[],
  answers: Record<string, InterviewPrompt[]>,
): AnalysisPayload {
  return {
    case_id: game.id,
    suspects: game.suspects.map(({ id, name, features }) => ({ id, name, features })),
    evidence: selectedClues.map(({ id, title, description, features, links }) => ({
      id, title, description, features, links,
    })),
    interviews: Object.entries(answers).flatMap(([suspectId, responses]) =>
      responses.map((response) => ({
        suspect_id: suspectId,
        contradiction: response.contradiction,
        note: response.note,
      })),
    ),
  };
}

export async function analyzeSuspects(
  game: Game,
  selectedClues: Clue[],
  answers: Record<string, InterviewPrompt[]>,
): Promise<AnalysisResponse> {
  return requestPythonApi<AnalysisResponse>(
    "/api/v1/analyze",
    buildAnalysisPayload(game, selectedClues, answers),
  );
}


export type AssistantReviewResponse = {
  mode: "local-ollama" | "offline-structured" | "offline-fallback";
  summary: string;
  claims: Array<{
    suspect_id?: string;
    suspect_name?: string;
    question?: string;
    claim?: string;
  }>;
  inconsistencies: string[];
  follow_up_questions: string[];
};

export async function reviewInterviewNotes(
  game: Game,
  selectedClues: Clue[],
  answers: Record<string, InterviewPrompt[]>,
): Promise<AssistantReviewResponse> {
  const interviews = Object.entries(answers).flatMap(([suspectId, responses]) => {
    const suspect = game.suspects.find((item) => item.id === suspectId);
    return responses.map((response) => ({
      suspect_id: suspectId,
      suspect_name: suspect?.name ?? suspectId,
      question: response.prompt,
      answer: response.answer,
      contradiction: response.contradiction,
      note: response.note,
    }));
  });
  return requestPythonApi<AssistantReviewResponse>("/api/v1/assistant/review", {
    case_id: game.id,
    evidence_titles: selectedClues.map((clue) => clue.title),
    interviews,
  });
}
