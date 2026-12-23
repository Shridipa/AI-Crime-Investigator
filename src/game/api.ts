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

async function requestPythonApi(path: string, init: RequestInit): Promise<Response> {
function buildApiUrl(path: string): string {
  let base = API_BASE;
  while (base.endsWith("/")) base = base.slice(0, -1);
  return `${base}${path}`;
}

async function requestPythonApi(path: string, init: RequestInit): Promise<Response> {
  const url = buildApiUrl(path);
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Cannot reach the FastAPI backend at ${API_BASE}. Start it with \`python -m uvicorn backend.app:app --reload --port 8000\` or run \`python dev.py\` from the project root.`,
      );
    }
    throw error;
  }
  return response;
}

export async function analyzeSuspects(
  game: Game,
  selectedClues: Clue[],
  answers: Record<string, InterviewPrompt[]>,
): Promise<AnalysisResponse> {
  const response = await requestPythonApi("/api/v1/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildAnalysisPayload(game, selectedClues, answers)),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body && typeof body.detail === "string"
      ? body.detail
      : "Python analysis service is unavailable.";
    throw new Error(detail);
  }
  return (await response.json()) as AnalysisResponse;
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
  const response = await requestPythonApi("/api/v1/assistant/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      case_id: game.id,
      evidence_titles: selectedClues.map((clue) => clue.title),
      interviews,
    }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body && typeof body.detail === "string"
      ? body.detail
      : "Python interview-review service is unavailable.";
    throw new Error(detail);
  }
  return (await response.json()) as AssistantReviewResponse;
}
