import { describe, expect, it } from "vitest";

import { activeEntry, bottomEntries, MENU_ENTRIES } from "./menu";

describe("bottomEntries", () => {
  it("barre du bas : quatre entrées, le reste dans le tiroir, rien de perdu", () => {
    const { main, drawer } = bottomEntries();
    expect(main.map((e) => e.key)).toEqual(["dashboard", "modules", "students", "library"]);
    expect(drawer.map((e) => e.key)).toEqual(["billing", "settings"]);
    expect([...main, ...drawer]).toEqual(MENU_ENTRIES);
  });
});

describe("activeEntry", () => {
  it("par préfixe d'URL", () => {
    expect(activeEntry("/modules/abc/build")).toBe("modules");
    expect(activeEntry("/modules")).toBe("modules");
    expect(activeEntry("/resources/x")).toBe("library");
    expect(activeEntry("/assessments/grids/g1/edit")).toBe("library");
    expect(activeEntry("/assessments")).toBe("dashboard");
    expect(activeEntry("/modulesx")).toBeNull();
    expect(activeEntry("/")).toBeNull();
  });
});
