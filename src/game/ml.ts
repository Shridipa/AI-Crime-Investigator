export type FeatureKey = "motive" | "opportunity" | "alibi" | "witness" | "corroboration";
export type Clue = {
  id: string;
  title: string;
  description: string;
  features: Partial<Record<FeatureKey, number>>;
  /** -1 clears this suspect, +1 implicates them; links are authored from the narrative evidence. */
  links: Record<string, number>;
};
export type Suspect = {
  id: string;
  name: string;
  features: Record<FeatureKey, number>;
};
export type InterviewEvidence = {
  id: string;
  contradiction: number;
  note: string;
};
export type SuspectScore = {
  id: string;
  probability: number;
  explanation: string;
  status: "ready" | "insufficient-evidence";
};

type Row = { x: number[]; y: number };
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function rng(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function noise(random: () => number) {
  return (random() + random() + random() + random() + random() + random() - 3) * 0.22;
}

/**
 * A small, deterministic Gaussian Naive Bayes classifier trained on synthetic
 * feature vectors. The inference function below receives evidence only: it is
 * never passed a case solution, culprit ID, or guilty label.
 */
function trainClassifier() {
  const random = rng(902109);
  const rows: Row[] = [];
  for (let index = 0; index < 420; index += 1) {
    const label = index % 2;
    const means = label
      ? [0.68, 0.76, 0.78, 0.72, 0.75]
      : [0.42, 0.39, 0.31, 0.36, 0.28];
    rows.push({ y: label, x: means.map((mean) => clamp(mean + noise(random))) });
  }

  const groups = [0, 1].map((label) => rows.filter((row) => row.y === label));
  const statistics = groups.map((group) =>
    Array.from({ length: 5 }, (_, featureIndex) => {
      const mean = group.reduce((sum, row) => sum + row.x[featureIndex], 0) / group.length;
      const variance = Math.max(
        0.012,
        group.reduce((sum, row) => sum + (row.x[featureIndex] - mean) ** 2, 0) / group.length,
      );
      return { mean, variance };
    }),
  );

  return (features: number[]) => {
    const logProbabilities = [0, 1].map((label) => {
      let logProbability = Math.log(groups[label].length / rows.length);
      for (let featureIndex = 0; featureIndex < 5; featureIndex += 1) {
        const { mean, variance } = statistics[label][featureIndex];
        logProbability +=
          -0.5 * Math.log(2 * Math.PI * variance) -
          (features[featureIndex] - mean) ** 2 / (2 * variance);
      }
      return logProbability;
    });
    const maximum = Math.max(...logProbabilities);
    const exponentials = logProbabilities.map((value) => Math.exp(value - maximum));
    return exponentials[1] / (exponentials[0] + exponentials[1]);
  };
}

const predict = trainClassifier();

function featureVector(
  suspect: Suspect,
  clues: Clue[],
  interviews: InterviewEvidence[],
): number[] {
  const linkedFeature = (feature: FeatureKey) =>
    clues.reduce((sum, clue) => {
      const link = clue.links[suspect.id] ?? 0;
      const value = clue.features[feature] ?? 0;
      return sum + value * link;
    }, 0);

  const contradiction = clamp(
    interviews.reduce(
      (sum, answer) => sum + (answer.contradiction >= 0.15 ? clamp(answer.contradiction) : 0),
      0,
    ),
  );

  // Static suspect profiles are only a weak prior (8%). Weak alibis and
  // unreliable witnesses increase suspicion: use 1 - strength, never strength.
  const weakPrior = (strength: number) => (1 - strength - 0.5) * 0.08;
  const evidenceWeight = 0.65;

  return [
    clamp(0.5 + weakPrior(1 - suspect.features.motive) + linkedFeature("motive") * evidenceWeight),
    clamp(0.5 + weakPrior(1 - suspect.features.opportunity) + linkedFeature("opportunity") * evidenceWeight),
    clamp(
      0.5 +
        weakPrior(suspect.features.alibi) +
        linkedFeature("alibi") * evidenceWeight +
        contradiction * 0.25,
    ),
    clamp(
      0.5 +
        weakPrior(suspect.features.witness) +
        linkedFeature("witness") * evidenceWeight +
        contradiction * 0.2,
    ),
    clamp(
      0.5 +
        weakPrior(1 - suspect.features.corroboration) +
        linkedFeature("corroboration") * evidenceWeight,
    ),
  ];
}

function explain(
  suspect: Suspect,
  clues: Clue[],
  interviews: InterviewEvidence[],
): string {
  const raised = clues
    .filter((clue) => (clue.links[suspect.id] ?? 0) > 0.05)
    .map((clue) => `+${clue.title}`);
  const lowered = clues
    .filter((clue) => (clue.links[suspect.id] ?? 0) < -0.05)
    .map((clue) => `−${clue.title}`);
  const contradictions = interviews
    .filter((answer) => answer.contradiction >= 0.15)
    .map((answer) => answer.note || "A selected answer conflicts with the evidence.");

  const details = [
    raised.length ? `Raised by: ${raised.join(", ")}.` : "",
    lowered.length ? `Lowered by: ${lowered.join(", ")}.` : "",
    contradictions.length ? `Interview contradictions: ${contradictions.join(" ")}` : "",
  ].filter(Boolean);
  return details.length
    ? details.join(" ")
    : "No direct suspect-linked evidence has changed this score.";
}

/**
 * Ranks suspects from pinned evidence and selected interview answers only.
 * No case object is accepted here, so culpritId/guilty labels are unavailable.
 */
export function analyzeSuspects(
  suspects: Suspect[],
  clues: Clue[],
  dialogue: Record<string, InterviewEvidence[]>,
): SuspectScore[] {
  const hasClueSignal = clues.some((clue) =>
    suspects.some((suspect) => Math.abs(clue.links[suspect.id] ?? 0) >= 0.05),
  );
  const hasContradiction = suspects.some((suspect) =>
    (dialogue[suspect.id] ?? []).some((answer) => answer.contradiction >= 0.15),
  );
  const status = hasClueSignal || hasContradiction ? "ready" : "insufficient-evidence";

  if (status === "insufficient-evidence") {
    return suspects.map((suspect) => ({
      id: suspect.id,
      probability: 0,
      explanation: "Insufficient evidence: no suspect-linked clues or specific contradictory answers were selected.",
      status,
    }));
  }

  const ranked = suspects
    .map((suspect) => {
      const selectedAnswers = dialogue[suspect.id] ?? [];
      return {
        suspect,
        probability: predict(featureVector(suspect, clues, selectedAnswers)),
      };
    })
    .sort((left, right) => right.probability - left.probability || left.suspect.id.localeCompare(right.suspect.id));

  const total = ranked.reduce((sum, row) => sum + row.probability, 0) || 1;
  return ranked.map(({ suspect, probability }) => ({
    id: suspect.id,
    probability: (probability / total) * 100,
    explanation: explain(suspect, clues, dialogue[suspect.id] ?? []),
    status,
  }));
}
