import { describe, expect, it } from "vitest";

import type { OralCriterion } from "./oral-space";
import { findNames, hashText, proposeText, routeNotes, textFields, textState } from "./oral-texts";

const criterion: OralCriterion = {
  id: "c1",
  label: "Présentation",
  weight: 10,
  axisId: null,
  isBonus: false,
  levels: ["Très clair", "Clair", "Confus", "Absent"].map((description, i) => ({
    points: 10 - i * 3,
    description,
  })),
};

describe("textes d'un oral", () => {
  it("ne confond pas un prénom avec un morceau de mot", () => {
    expect(findNames("Léa présente, Léandre écoute", ["Lea"]).map((h) => h.start)).toEqual([0]);
  });

  it("un texte validé est à revoir si le texte ou la lettre change", () => {
    const entry = {
      text: "Clair.",
      state: "validated" as const,
      hash: hashText("Clair."),
      letter: "B",
      sources: [],
    };
    expect(textState(entry, "B")).toBe("validated");
    expect(textState(entry, "A")).toBe("to_review");
    expect(textState({ ...entry, text: "Confus." }, "B")).toBe("to_review");
    expect(textState({ ...entry, text: " " }, "B")).toBe("empty");
  });

  it("ne recopie jamais une note privée dans un texte destiné aux étudiant·es", () => {
    const secret = "Semble très stressé pendant sa présentation";
    for (const field of textFields([criterion])) {
      const proposal = proposeText(field, {
        criteria: [criterion],
        letters: { c1: "B" },
        criterionNotes: { c1: secret },
        pad: secret,
      });
      expect(proposal.text).not.toContain("stressé");
    }
  });

  it("ne propose rien sans lettre", () => {
    for (const field of textFields([criterion]))
      expect(
        proposeText(field, { criteria: [criterion], letters: {}, criterionNotes: {}, pad: "" })
          .text,
      ).toBe("");
  });
});

describe("routeNotes", () => {
  const input = {
    criteria: [criterion],
    criterionNotes: {},
    personNotes: {},
    members: [{ id: "s1", firstName: "Léa", name: "Léa Martin" }],
  };

  it("une remarque sur une personne ne va jamais dans un texte de groupe", () => {
    const [line] = routeNotes({ ...input, pad: "Léa soigne la présentation" });
    expect(line.dest).toBe("person");
    expect(line.target).toBe("s1");
  });

  it("une note trop courte n'est rangée nulle part ; dans le doute, carnet privé", () => {
    const notes = routeNotes({ ...input, pad: "Bien vu\nAmbiance un peu tendue" });
    expect(notes.map((n) => n.dest)).toEqual(["nowhere", "notebook"]);
  });

  it("ne propose pas deux fois une note déjà répartie", () => {
    const [line] = routeNotes({ ...input, pad: "Ambiance un peu tendue" });
    expect(routeNotes({ ...input, pad: "Ambiance un peu tendue" }, { [line.key]: {} })).toEqual([]);
  });
});
