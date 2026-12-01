import { describe, expect, it } from "vitest";

import { frDate, frTime, parisInstant } from "./fr-time";

describe("dates à l'heure de Paris", () => {
  it("juste après minuit à Paris, c'est déjà le jour suivant", () => {
    expect(frDate("2026-11-08T23:30:00Z")).toBe("09/11/2026");
    expect(frTime("2026-11-08T23:30:00Z")).toBe("0 h 30");
  });
  it("une date seule garde son jour, en été comme en hiver", () => {
    expect(frDate("2026-11-09")).toBe("09/11/2026");
    expect(frDate("2026-07-01")).toBe("01/07/2026");
  });
  it("tient compte du changement d'heure", () => {
    expect(parisInstant("2026-03-29", 1, 30)?.toISOString()).toBe("2026-03-29T00:30:00.000Z");
    expect(parisInstant("2026-03-29", 3, 30)?.toISOString()).toBe("2026-03-29T01:30:00.000Z");
    expect(parisInstant("2026-10-25", 3, 30)?.toISOString()).toBe("2026-10-25T02:30:00.000Z");
  });
  it("refuse une date mal écrite", () => {
    expect(parisInstant("25/10/2026", 3, 30)).toBeNull();
  });
});
