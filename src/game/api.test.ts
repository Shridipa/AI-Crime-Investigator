import { describe, expect, it } from "vitest";
import { games } from "./caseData";
import { buildAnalysisPayload } from "./api";

describe("Python analysis API payload", () => {
  it("sends only selected evidence and interview signals", () => {
    const game = games[0];
    const payload = buildAnalysisPayload(game, [game.clues[0]], {
      [game.suspects[0].id]: [{
        id: "answer-1",
        prompt: "Where were you?",
        answer: "At home.",
        contradiction: 0.7,
        note: "The access log conflicts with this account.",
      }],
    });
    expect(payload.evidence).toHaveLength(1);
    expect(payload.interviews).toHaveLength(1);
    expect(payload.interviews[0].contradiction).toBe(0.7);
    expect(payload).not.toHaveProperty("culpritId");
    expect(payload.suspects[0]).not.toHaveProperty("guilty");
    expect(payload.suspects[0]).not.toHaveProperty("solution");
  });

  it("does not send case-solution or key-clue metadata", () => {
    const game = games[1];
    const payload = buildAnalysisPayload(game, game.clues, {});
    expect(payload).not.toHaveProperty("culpritId");
    expect(payload).not.toHaveProperty("keyClueIds");
    expect(payload.suspects.every((suspect) => !("guilty" in suspect))).toBe(true);
  });
});
