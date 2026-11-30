import { describe, expect, it } from "vitest";

import {
  ASSESSMENT_KINDS,
  assessmentKindOf,
  examKindForKind,
  kindBlocks,
  typeTextForKind,
} from "./kind";
import { SCHOOL_GRADE_TYPE } from "./module-notes";

describe("assessmentKindOf", () => {
  it("le type enregistré passe avant tout", () => {
    expect(assessmentKindOf({ kind: "oral", type: "QCM", exam_kind: "files" })).toBe("oral");
  });
  it("se déduit des anciennes colonnes", () => {
    expect(assessmentKindOf({ type: SCHOOL_GRADE_TYPE })).toBe("school_grade");
    expect(assessmentKindOf({ type: "Point d’étape" })).toBe("progress_review");
    expect(assessmentKindOf({ title: "Étude de cas" })).toBe("open_questions");
    expect(assessmentKindOf({ exam_kind: "qcm" })).toBe("quiz");
    expect(assessmentKindOf({ type: "Oral de groupe" })).toBe("oral");
    expect(assessmentKindOf({ kind: "inconnu" })).toBe("other");
    expect(assessmentKindOf({})).toBe("other");
  });
  it("chaque libellé proposé redonne son type", () => {
    for (const option of ASSESSMENT_KINDS)
      expect(assessmentKindOf({ type: option.typeLabel })).toBe(option.value);
  });
});

describe("typeTextForKind", () => {
  it("garde un texte qui correspond déjà, remplace les autres", () => {
    expect(typeTextForKind("oral", "Oral de groupe")).toBe("Oral de groupe");
    expect(typeTextForKind("quiz", "Oral de groupe")).toBe("QCM");
    expect(typeTextForKind("other", " Mise en situation ")).toBe("Mise en situation");
  });
});

describe("blocs et type d'épreuve", () => {
  it("une note de l'école n'a ni sujet ni grille, mais un coefficient imposé", () => {
    const blocks = kindBlocks("school_grade");
    expect(blocks.subject).toBe(false);
    expect(blocks.grid).toBe(false);
    expect(blocks.imposedCoefficient).toBe(true);
  });
  it("un oral n'attend pas de rendu", () => {
    expect(kindBlocks("oral").submissions).toBe(false);
    expect(kindBlocks("files").submissions).toBe(true);
  });
  it("donne l'ancien type d'épreuve", () => {
    expect(examKindForKind("open_questions")).toBe("qcm");
    expect(examKindForKind("progress_review")).toBe("files");
    expect(examKindForKind("school_grade")).toBeNull();
  });
});
