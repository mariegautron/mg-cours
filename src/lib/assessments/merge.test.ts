import { describe, expect, it } from "vitest";

import { mergeGradeContent, parseGradeBase, type GradeContent } from "./merge";

const content = (over: Partial<GradeContent> = {}): GradeContent => ({
  scores: { a: 2, b: 3 },
  comments: { a: "Clair" },
  strengths: null,
  progress: null,
  feedback: "Bien",
  ...over,
});

describe("mergeGradeContent", () => {
  it("garde les deux modifications quand elles portent sur des champs différents", () => {
    const res = mergeGradeContent(
      content(),
      content({ scores: { a: 4, b: 3 } }),
      content({ scores: { a: 2, b: 1 } }),
    );
    expect(res.merged.scores).toEqual({ a: 4, b: 1 });
    expect(res.conflicts).toEqual([]);
    expect(res.changedElsewhere).toEqual(["score:b"]);
  });

  it("signale un conflit et n'écrase rien", () => {
    const res = mergeGradeContent(
      content(),
      content({ feedback: "Le mien", scores: { a: 4, b: 3 } }),
      content({ feedback: "L'autre", scores: { a: 1, b: 3 } }),
    );
    expect(res.conflicts).toEqual(["score:a", "feedback"]);
    expect(res.merged.scores.a).toBe(1);
    expect(res.merged.feedback).toBe("L'autre");
  });

  it("la même valeur des deux côtés n'est pas un conflit", () => {
    const changed = content({ strengths: "Autonomie" });
    const res = mergeGradeContent(content(), changed, changed);
    expect(res.conflicts).toEqual([]);
    expect(res.merged.strengths).toBe("Autonomie");
  });

  it("efface un champ vidé ici et pas touché ailleurs ; 0 n'est pas vide", () => {
    const res = mergeGradeContent(
      content(),
      content({ scores: { a: 0 }, comments: {} }),
      content(),
    );
    expect(res.merged.scores).toEqual({ a: 0 });
    expect(res.merged.comments).toEqual({});
  });
});

describe("parseGradeBase", () => {
  it("rend null si la base manque ou est illisible", () => {
    expect(parseGradeBase(null)).toBeNull();
    expect(parseGradeBase("")).toBeNull();
    expect(parseGradeBase("{pas du json")).toBeNull();
  });
  it("écarte les valeurs du mauvais type", () => {
    const raw = JSON.stringify({ scores: { a: 2, b: "3" }, comments: { a: 1, b: "ok" } });
    expect(parseGradeBase(raw)).toEqual({
      scores: { a: 2 },
      comments: { b: "ok" },
      strengths: null,
      progress: null,
      feedback: null,
    });
  });
});
