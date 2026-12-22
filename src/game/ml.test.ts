import { describe, expect, it } from "vitest";
import { games } from "./caseData";
import { analyzeSuspects, type Clue, type InterviewEvidence } from "./ml";

describe("evidence-linked suspect model", () => {
  it.each(games.map((game) => [game.title, game] as const))(
    "%s: key narrative clues put the authored culprit at least 10 points ahead",
    (_title, game) => {
      const keyClues = game.clues.filter((clue) => game.keyClueIds.includes(clue.id));
      const ranking = analyzeSuspects(game.suspects, keyClues, {});
      const culprit = ranking.find((row) => row.id === game.culpritId);
      const runnerUp = ranking.find((row) => row.id !== game.culpritId);
      expect(culprit?.status).toBe("ready");
      expect(culprit!.probability - runnerUp!.probability).toBeGreaterThanOrEqual(10);
    },
  );

  it.each(games.map((game) => [game.title, game] as const))(
    "%s: an exonerating clue lowers the linked suspect's score",
    (_title, game) => {
      // Resolve the link against this case's actual suspect roster. This prevents
      // an unrelated/stale suspect ID in clue metadata from becoming the test target.
      const exonerating = game.clues.find((clue) =>
        game.suspects.some((suspect) => (clue.links[suspect.id] ?? 0) <= -0.1),
      );
      expect(exonerating, `Expected an exonerating clue in ${game.title}`).toBeDefined();
      const clearedSuspect = game.suspects.find(
        (suspect) => (exonerating!.links[suspect.id] ?? 0) <= -0.1,
      );
      expect(clearedSuspect, `Expected a valid exonerated suspect in ${game.title}`).toBeDefined();

      const without = analyzeSuspects(
        game.suspects,
        game.clues.filter((clue) => clue.id !== exonerating!.id),
        {},
      ).find((row) => row.id === clearedSuspect!.id);
      const withClue = analyzeSuspects(game.suspects, game.clues, {}).find(
        (row) => row.id === clearedSuspect!.id,
      );
      expect(without, `Expected baseline score for ${clearedSuspect!.id}`).toBeDefined();
      expect(withClue, `Expected score with exonerating clue for ${clearedSuspect!.id}`).toBeDefined();
      expect(withClue!.probability).toBeLessThan(without!.probability);
      expect(withClue!.explanation).toContain(`−${exonerating!.title}`);
    },
  );

  it("allows a misleading clue to point the model toward an innocent suspect", () => {
    const game = games[0];
    const misleading: Clue = {
      id: "misleading-witness",
      title: "Unverified witness tip",
      description: "A witness incorrectly places Mara near the gallery.",
      features: { motive: 1, opportunity: 0.8 },
      links: { mara: 1, leon: -0.5, ines: 0 },
    };
    const ranking = analyzeSuspects(game.suspects, [misleading], {});
    expect(ranking[0].id).toBe("mara");
    expect(ranking[0].id).not.toBe(game.culpritId);
  });

  it("returns insufficient evidence when no clue or contradiction is selected", () => {
    const game = games[0];
    const ranking = analyzeSuspects(game.suspects, [], {});
    expect(ranking.every((row) => row.status === "insufficient-evidence")).toBe(true);
    expect(ranking.every((row) => row.probability === 0)).toBe(true);
  });

  it("does not treat the number of interviews as suspicion", () => {
    const game = games[0];
    const emptyAnswers: Record<string, InterviewEvidence[]> = { leon: [] };
    const manyNonContradictoryAnswers: Record<string, InterviewEvidence[]> = {
      leon: [
        { id: "one", contradiction: 0.1, note: "No direct contradiction." },
        { id: "two", contradiction: 0.1, note: "No direct contradiction." },
        { id: "three", contradiction: 0.1, note: "No direct contradiction." },
      ],
    };
    expect(analyzeSuspects(game.suspects, game.clues, emptyAnswers)).toEqual(
      analyzeSuspects(game.suspects, game.clues, manyNonContradictoryAnswers),
    );
  });

  it("is deterministic for identical evidence and answers", () => {
    const game = games[1];
    const answers = {
      silas: [{ id: "tunnel", contradiction: 0.9, note: "Fresh marks contradict the flood claim." }],
    };
    expect(analyzeSuspects(game.suspects, game.clues, answers)).toEqual(
      analyzeSuspects(game.suspects, game.clues, answers),
    );
  });

  it("uses weak alibis and unreliable witnesses as suspicion signals", () => {
    const game = games[0];
    const withWeakProfile = game.suspects.map((suspect) =>
      suspect.id === "mara"
        ? { ...suspect, features: { ...suspect.features, alibi: 0.1, witness: 0.1 } }
        : suspect,
    );
    const withStrongProfile = game.suspects.map((suspect) =>
      suspect.id === "mara"
        ? { ...suspect, features: { ...suspect.features, alibi: 0.9, witness: 0.9 } }
        : suspect,
    );
    const weak = analyzeSuspects(withWeakProfile, game.clues, {}).find((row) => row.id === "mara")!;
    const strong = analyzeSuspects(withStrongProfile, game.clues, {}).find((row) => row.id === "mara")!;
    expect(weak.probability).toBeGreaterThan(strong.probability);
  });
});
