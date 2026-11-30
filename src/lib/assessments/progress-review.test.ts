import { describe, expect, it } from "vitest";

import {
  isUngradedReview,
  markHistory,
  proposeComment,
  proposeGlobal,
  reviewCriteria,
  reviewGaps,
  reviewState,
} from "./progress-review";

const row = {
  state: "draft",
  marks: {},
  comments: {},
  global_comment: "",
  published_at: null,
  done_at: null,
};

describe("point d'étape", () => {
  it("compte comme non noté sauf si « Noté » est coché", () => {
    expect(isUngradedReview({ type: "Point d’étape" })).toBe(true);
    expect(isUngradedReview({ type: "Point d’étape", review_graded: true })).toBe(false);
    expect(isUngradedReview({ type: "QCM" })).toBe(false);
  });

  it("reprend les critères choisis, jamais un bonus", () => {
    const criteria = [{ id: "a" }, { id: "b" }, { id: "c", is_bonus: true }];
    expect(reviewCriteria(criteria, null).map((c) => c.id)).toEqual(["a", "b"]);
    expect(reviewCriteria(criteria, ["b", "c"]).map((c) => c.id)).toEqual(["b"]);
  });

  it("suit l'état du retour", () => {
    expect(reviewState(null)).toBe("to_comment");
    expect(reviewState({ ...row, comments: { a: "  " } })).toBe("to_comment");
    expect(reviewState({ ...row, marks: { a: "ahead" } })).toBe("in_progress");
    const done = { ...row, state: "done", done_at: "2026-11-10T10:00:00Z" };
    expect(reviewState(done)).toBe("done");
    expect(reviewState({ ...done, published_at: "2026-11-10T11:00:00Z" })).toBe("published");
    // Terminé de nouveau après la publication : à republier.
    expect(reviewState({ ...done, published_at: "2026-11-10T09:00:00Z" })).toBe("done");
  });

  it("vouvoie un groupe et tutoie une personne", () => {
    expect(proposeComment("ahead", "Backlog", true)).toBe("Vous êtes en avance sur backlog.");
    expect(proposeComment("ahead", "Backlog", false)).toBe("Tu es en avance sur backlog.");
    const criteria = [
      { id: "a", label: "Backlog" },
      { id: "b", label: "Démo" },
    ];
    expect(proposeGlobal({ a: "ahead", b: "review" }, criteria, true)).toBe(
      "Vous êtes en avance sur backlog. Points à revoir avant la suite : démo.",
    );
    expect(proposeGlobal({}, criteria, true)).toBe("");
  });

  it("liste ce qui manque", () => {
    const criteria = [{ id: "a", label: "Backlog" }];
    expect(reviewGaps(criteria, { a: "ahead" }, { a: "Bien" }, "Bravo")).toEqual([]);
    expect(reviewGaps(criteria, {}, {}, " ")).toHaveLength(3);
  });

  it("résume l'historique d'un critère sans les repères inconnus", () => {
    expect(
      markHistory([
        { date: null, mark: "review" },
        { date: null, mark: "inconnu" },
        { date: null, mark: "on_track" },
      ]),
    ).toBe("À revoir → Sur la bonne voie");
  });
});
