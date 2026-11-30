import { describe, expect, it } from "vitest";

import {
  deadlineOf,
  lateLabel,
  lateMinutes,
  MAX_FILES_PER_DEPOSIT,
  parisDayTime,
  parisLongDateTime,
  parseAccepts,
  parseMode,
  storageName,
  validateDeposit,
} from "./rules";

const iso = (date: string | null, time: string | null) =>
  deadlineOf(date, time)?.toISOString() ?? null;

describe("deadlineOf (heure de Paris)", () => {
  it("lit l'heure d'hiver et l'heure d'été", () => {
    expect(iso("2026-11-09", "18:00")).toBe("2026-11-09T17:00:00.000Z");
    expect(iso("2026-07-01", "18:00:00")).toBe("2026-07-01T16:00:00.000Z");
  });

  it("vaut 23 h 59 sans heure", () => {
    expect(iso("2026-11-09", null)).toBe("2026-11-09T22:59:00.000Z");
  });

  it("minuit reste le bon jour à Paris", () => {
    expect(iso("2026-11-09", "00:00")).toBe("2026-11-08T23:00:00.000Z");
  });

  it("passage à l'heure d'été (29 mars 2026) : avant et après le changement", () => {
    expect(iso("2026-03-29", "01:30")).toBe("2026-03-29T00:30:00.000Z");
    expect(iso("2026-03-29", "03:30")).toBe("2026-03-29T01:30:00.000Z");
  });

  it("passage à l'heure d'hiver (25 octobre 2026) : avant et après le changement", () => {
    expect(iso("2026-10-25", "01:30")).toBe("2026-10-24T23:30:00.000Z");
    expect(iso("2026-10-25", "03:30")).toBe("2026-10-25T02:30:00.000Z");
  });

  it("refuse une date absente ou mal écrite", () => {
    expect(iso(null, "10:00")).toBeNull();
    expect(iso("09/11/2026", "10:00")).toBeNull();
  });
});

describe("retard", () => {
  const deadline = new Date("2026-11-09T17:00:00Z");
  it("0 à l'heure pile, en avance ou sans date limite", () => {
    expect(lateMinutes(deadline, deadline)).toBe(0);
    expect(lateMinutes(deadline, new Date("2026-11-09T16:00:00Z"))).toBe(0);
    expect(lateMinutes(null, deadline)).toBe(0);
  });
  it("arrondit à la minute entamée", () => {
    expect(lateMinutes(deadline, new Date("2026-11-09T17:00:01Z"))).toBe(1);
  });
  it("s'écrit en minutes, heures, puis jours", () => {
    expect(lateLabel(35)).toBe("35 min");
    expect(lateLabel(60)).toBe("1 h");
    expect(lateLabel(24 * 60)).toBe("1 j");
    expect(lateLabel(27 * 60)).toBe("1 j 3 h");
  });
});

describe("ce qui est déposé", () => {
  it("refuse un dépôt vide et ce que l'évaluation ne demande pas", () => {
    expect(validateDeposit({ files: [], link: "  " }, "both").ok).toBe(false);
    expect(validateDeposit({ files: [], link: "https://exemple.fr" }, "file").ok).toBe(false);
    const file = { name: "rendu.pdf", size: 1000, mime: "application/pdf" };
    expect(validateDeposit({ files: [file], link: null }, "link").ok).toBe(false);
  });
  it("refuse trop de fichiers", () => {
    const file = { name: "rendu.pdf", size: 1000, mime: "application/pdf" };
    const files = Array.from({ length: MAX_FILES_PER_DEPOSIT + 1 }, () => file);
    expect(validateDeposit({ files, link: null }, "both").ok).toBe(false);
  });
  it("valeurs inconnues : fichiers et liens, rendu ailleurs", () => {
    expect(parseAccepts("autre")).toBe("both");
    expect(parseAccepts("link")).toBe("link");
    expect(parseMode(undefined)).toBe("elsewhere");
    expect(parseMode("app")).toBe("app");
  });
  it("donne un nom de fichier sans accent, espace ni point au début", () => {
    expect(storageName("Étude de cas.pdf")).toBe("Etude-de-cas.pdf");
    expect(storageName("../secret")).toBe("secret");
    expect(storageName("")).toBe("fichier");
  });
});

describe("affichage à l'heure de Paris", () => {
  it("bascule sur le jour suivant après minuit à Paris", () => {
    expect(parisDayTime("2026-11-07T23:18:00Z")).toBe("8/11 à 0 h 18");
    expect(parisLongDateTime("2026-11-12T10:07:00Z")).toBe("12 novembre 2026 à 11 h 07");
  });
});
