import { describe, expect, it } from "vitest";

import {
  answerState,
  clampPoints,
  copyProgress,
  criterionCommentTexts,
  criterionScores,
  nextInOrder,
  planCopyWrite,
  prefillPoints,
  suggestedCriterionLetter,
  type AnswerEntry,
} from "./open-review";
import type { OralCriterion } from "./oral-space";

const criterion: OralCriterion = {
  id: "c1",
  label: "Analyse",
  weight: 10,
  axisId: null,
  isBonus: false,
  levels: [10, 7, 4, 0].map((points) => ({ points, description: `${points} points` })),
};

const validated = (letter: string, points: number, comment = ""): AnswerEntry => ({
  letter,
  points,
  comment,
  validated_at: "2026-11-20T10:00:00Z",
  validated: { letter, points, comment },
});

const drawn = [
  { position: 1, questionId: "q1", points: 2 },
  { position: 2, questionId: "q2", points: 2 },
];
const links = { q1: ["c1"], q2: ["c1"] };

describe("état d'une réponse", () => {
  it("à valider, validée, modifiée ensuite", () => {
    expect(answerState(undefined)).toBe("pending");
    expect(answerState(validated("A", 2))).toBe("validated");
    expect(answerState({ ...validated("A", 2), points: 1 })).toBe("modified");
  });
  it("une réponse modifiée ne compte plus comme validée", () => {
    const entries = { "1": validated("A", 2), "2": { ...validated("B", 1), comment: "Revu" } };
    expect(copyProgress(drawn, entries)).toEqual({ validated: 1, total: 2, complete: false });
    expect(copyProgress([], {}).complete).toBe(false);
  });
});

describe("points", () => {
  it("restent entre 0 et le barème", () => {
    expect(clampPoints(5, 2)).toBe(2);
    expect(clampPoints(-1, 2)).toBe(0);
    expect(clampPoints(Number.NaN, 2)).toBe(0);
  });
  it("se pré-remplissent d'après le palier du critère, sinon par tiers", () => {
    expect(prefillPoints("B", 2, [criterion])).toBe(1.4);
    expect(prefillPoints("A", 2, [])).toBe(2);
    expect(prefillPoints("D", 2, [])).toBe(0);
    expect(prefillPoints("", 2, [])).toBeNull();
  });
  it("ne proposent une lettre que si toutes les réponses ont la même", () => {
    expect(suggestedCriterionLetter(["B", "B"])).toBe("B");
    expect(suggestedCriterionLetter(["A", "B"])).toBeNull();
    expect(suggestedCriterionLetter([])).toBeNull();
  });
});

describe("planCopyWrite", () => {
  const input = { drawn, links, criteria: [criterion], maxScore: 20 };

  it("ramène la somme au barème et range les commentaires par critère", () => {
    const plan = planCopyWrite({
      ...input,
      entries: { "1": validated("A", 2, "Précis"), "2": validated("B", 1) },
      criterionLetters: { c1: "B" },
    });
    expect(plan.blockers).toEqual([]);
    expect(plan.total).toBe(3);
    expect(plan.value).toBe(15);
    expect(criterionScores(plan, [criterion])).toEqual({ c1: 7 });
    expect(criterionCommentTexts(plan)).toEqual({ c1: "Question 1 : Précis" });
  });

  it("bloque tant qu'une réponse ou une lettre manque", () => {
    const plan = planCopyWrite({
      ...input,
      entries: { "1": validated("A", 2) },
      criterionLetters: {},
    });
    expect(plan.notWritten).toEqual([2]);
    expect(plan.blockers).toHaveLength(2);
  });

  it("bloque une question rattachée à aucun critère", () => {
    const plan = planCopyWrite({
      ...input,
      links: { q1: ["c1"] },
      entries: { "1": validated("A", 2), "2": validated("A", 2) },
      criterionLetters: { c1: "A" },
    });
    expect(plan.blockers).toHaveLength(1);
  });
});

describe("nextInOrder", () => {
  const items = [{ id: "a" }, { id: "b" }];
  it("donne la suivante, ou null à la fin et hors liste", () => {
    expect(nextInOrder(items, "a")).toEqual({ id: "b" });
    expect(nextInOrder(items, "b")).toBeNull();
    expect(nextInOrder(items, "z")).toBeNull();
  });
});
