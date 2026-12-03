import { describe, expect, it } from "vitest";

import { withoutTimetable } from "./timetable";

describe("withoutTimetable", () => {
  it("retire le déroulé minuté et son titre resté vide", () => {
    const text = [
      "Cours interactif, puis atelier par 4.",
      "",
      "## Déroulé (120 min)",
      "- 13:00–13:05 · Accueil : c'est la promo de l'Agile",
      "- 13:05–13:17 · Cadre : projet individuel",
      "  - livrables, socle technique",
      "- 13:32–13:37 · Pause",
    ].join("\n");
    expect(withoutTimetable(text)).toBe("Cours interactif, puis atelier par 4.");
  });

  it("reconnaît « 9h30 », « 9h – 10h » et un titre en gras", () => {
    const text = "**Déroulé**\n9h30 - 10h : cours\n- 9h – 10h atelier\n\nTravail en binôme.";
    expect(withoutTimetable(text)).toBe("Travail en binôme.");
  });

  it("garde les durées qui ne sont pas des créneaux", () => {
    const text = "## Modalités\n- 2 h de TP en binôme\n- Cours de 45 min";
    expect(withoutTimetable(text)).toBe(text);
  });

  it("rien d'autre que le déroulé : vide", () => {
    expect(withoutTimetable("## Déroulé\n- 13:00 Accueil")).toBeNull();
  });
});
