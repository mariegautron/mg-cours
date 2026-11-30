import { describe, expect, it } from "vitest";

import { dayJReadiness, espaceUpToDate, upcomingAssessments, type DayJInput } from "./day-j";

const input: DayJInput = {
  moduleId: "m1",
  id: "a1",
  title: "Dossier",
  date: "2026-11-20",
  courseId: "c1",
  courseDate: "2026-11-20",
  prepStatus: "ready",
  objective: "Objectif",
  subject: "Sujet",
  deliverableMd: null,
  evaluatedMd: null,
  gradingGridId: "g1",
  groupCount: 1,
  isGroupGrade: true,
  examKind: "files",
  type: null,
  whereToSubmit: null,
  submitMode: "app",
  files: [],
};
const missing = (over: Partial<DayJInput>) =>
  dayJReadiness({ ...input, ...over }).missing.map((i) => i.key);

describe("dayJReadiness", () => {
  it("tout est prêt ; un fichier joint reste facultatif", () => {
    expect(missing({})).toEqual([]);
  });
  it("signale la grille, les groupes et l'endroit où rendre", () => {
    expect(missing({ gradingGridId: null })).toEqual(["grid"]);
    expect(missing({ groupCount: 0 })).toEqual(["groups"]);
    expect(missing({ submitMode: "elsewhere", whereToSubmit: " " })).toEqual(["where"]);
  });
  it("signale une date différente de la séance, sauf pour un point d'étape non noté", () => {
    expect(missing({ courseDate: "2026-11-21" })).toEqual(["date"]);
    expect(missing({ courseDate: "2026-11-21", ungradedReview: true })).toEqual([]);
    expect(missing({ courseId: null })).toEqual(["date"]);
  });
  it("un QCM demande sa publication, pas de grille", () => {
    const qcm = { rulesOk: true, drawsPrepared: true, opened: false };
    expect(missing({ examKind: "qcm", gradingGridId: null, qcm })).toEqual(["qcm-open"]);
  });
});

describe("espaceUpToDate", () => {
  const current = {
    title: "Dossier",
    date: "2026-11-20",
    where_to_submit: null,
    objective: null,
    subject: null,
    deliverable_md: null,
    evaluated_md: null,
  };
  const published = { title: "Dossier", date: "2026-11-20", whereToSubmit: "", sections: [] };
  it("compare le titre, la date et le mode de rendu", () => {
    expect(espaceUpToDate(undefined, current)).toBe(false);
    expect(espaceUpToDate(published, current)).toBe(true);
    expect(espaceUpToDate({ ...published, title: "Autre" }, current)).toBe(false);
    expect(espaceUpToDate({ ...published, submit: { mode: "app" } }, current)).toBe(false);
  });
});

describe("upcomingAssessments", () => {
  it("garde aujourd'hui et le dernier jour, triés, y compris autour du changement d'heure", () => {
    const list = ["2026-11-08", "2026-10-25", "2026-10-24", "2026-11-09", null].map((date) => ({
      date,
    }));
    expect(upcomingAssessments(list, "2026-10-25").map((a) => a.date)).toEqual([
      "2026-10-25",
      "2026-11-08",
    ]);
  });
});
