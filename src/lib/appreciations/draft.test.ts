import { describe, expect, it } from "vitest";

import { behaviourTheme, buildDraft, choosePhrase, memorySentence, type DraftInput } from "./draft";

const input: DraftInput = {
  seed: "s1",
  variant: 0,
  ownTags: [],
  groupTags: [],
  hasOral: false,
  memories: "",
  firstName: "Léa",
  criteria: [
    { label: "Backlog", points: 9, max: 10 },
    { label: "Démo", points: 3, max: 10 },
  ],
  notes: [{ title: "Étude de cas", value: 14 }],
  max: 500,
};

describe("memorySentence", () => {
  it("passe au « tu » quand le sujet et le verbe sont simples", () => {
    expect(memorySentence("Léa a mené son équipe", "Léa")).toBe("Tu as mené ton équipe.");
    expect(memorySentence("- elle aide ses camarades. Autre chose", "Léa")).toBe(
      "Tu aides tes camarades.",
    );
  });
  it("garde la phrase telle quelle sinon, et rend null sans souvenir", () => {
    expect(memorySentence("travail soigné", "Léa")).toBe("Travail soigné.");
    expect(memorySentence("  ", "Léa")).toBeNull();
  });
});

describe("behaviourTheme", () => {
  it("les observations de la personne passent avant l'oral et le groupe", () => {
    const base = { ownTags: [], groupTags: ["participation" as const], hasOral: true };
    expect(behaviourTheme({ ...base, ownTags: ["difficulty"] })).toBe("difficulty");
    expect(behaviourTheme(base)).toBe("oral");
    expect(behaviourTheme({ ...base, hasOral: false })).toBe("group");
    expect(behaviourTheme({ ownTags: [], groupTags: ["absent_late"], hasOral: false })).toBe(
      "generic",
    );
  });
});

describe("buildDraft", () => {
  it("est stable, et change avec « Une autre proposition »", () => {
    expect(buildDraft(input, [])).toBe(buildDraft(input, []));
    expect(buildDraft({ ...input, variant: 1 }, [])).not.toBe(buildDraft(input, []));
  });
  it("cite le meilleur critère et le plus faible", () => {
    const text = buildDraft(input, []);
    expect(text).toContain("Backlog");
    expect(text).toContain("Démo");
  });
  it("reprend les souvenirs de Marie", () => {
    expect(buildDraft({ ...input, memories: "Léa a mené son équipe" }, [])).toContain(
      "Tu as mené ton équipe.",
    );
  });
  it("n'appelle pas point fort un critère réussi à moins de la moitié", () => {
    const weak = { ...input, criteria: [{ label: "Backlog", points: 2, max: 10 }], notes: [] };
    expect(buildDraft(weak, [])).not.toContain("Backlog");
  });
  it("se raccourcit quand la limite de l'école est courte", () => {
    const full = buildDraft(input, []);
    expect(buildDraft({ ...input, max: full.length - 1 }, []).length).toBeLessThan(full.length);
  });
});

describe("choosePhrase", () => {
  it("évite une formulation déjà employée, sauf si toutes le sont", () => {
    expect(choosePhrase(["A.", "B."], 0, ["A. Suite"])).toBe("B.");
    expect(choosePhrase(["A.", "B."], 0, ["A. B."])).toBe("A.");
  });
});
