import { describe, expect, it } from "vitest";

import { drawnQuestions } from "./drawn";

describe("drawnQuestions", () => {
  it("lit un tirage, même sans ses textes facultatifs", () => {
    const drawn = [{ question_id: "q1", type: "open", points: 2 }];
    expect(drawnQuestions(drawn)).toEqual(drawn);
  });
  it("rend une liste vide sans tirage", () => {
    expect(drawnQuestions(null)).toEqual([]);
    expect(drawnQuestions([])).toEqual([]);
  });
  it("refuse un tirage illisible au lieu de calculer une fausse note", () => {
    expect(() => drawnQuestions({})).toThrow();
    expect(() => drawnQuestions([{ question_id: "q1", type: "open" }])).toThrow();
  });
});
