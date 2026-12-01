import { describe, expect, it } from "vitest";

import { splitLongWord } from "./document-fonts";
import { pdfText, pdfTextDeep } from "./pdf-text";

describe("pdfText", () => {
  it("garde les accents, la typographie française et les symboles des polices", () => {
    expect(pdfText("Coût : 1 200 € → ≥ 80 % ≠ 100 % ✓ « là »")).toBe(
      "Coût : 1 200 € → ≥ 80 % ≠ 100 % ✓ « là »",
    );
  });

  it("remplace les emoji courants par un symbole", () => {
    expect(pdfText("✅ fait, ❌ raté, ➡️ suite, ⭐ bonus")).toBe(
      "✓ fait, ✗ raté, → suite, ★ bonus",
    );
  });

  it("retire les autres emoji sans laisser d'espace en trop", () => {
    expect(pdfText("🚀 Introduction")).toBe("Introduction");
    expect(pdfText("Le sprint 🏃‍♀️ commence")).toBe("Le sprint commence");
    expect(pdfText("- 💡 Astuce")).toBe("- Astuce");
  });

  it("garde l'indentation des listes imbriquées", () => {
    expect(pdfText("- 📌 A\n    - B")).toBe("- A\n    - B");
  });

  it("parcourt un objet sans toucher aux images", () => {
    const data = { title: "🎯 Objectifs", img: "data:image/png;base64,AAA", list: ["✅ ok"], n: 3 };
    expect(pdfTextDeep(data)).toEqual({
      title: "Objectifs",
      img: "data:image/png;base64,AAA",
      list: ["✓ ok"],
      n: 3,
    });
  });
});

describe("splitLongWord", () => {
  it("ne coupe pas un mot normal", () => {
    expect(splitLongWord("rétrospective")).toEqual(["rétrospective"]);
  });

  it("coupe une adresse web après les barres", () => {
    expect(splitLongWord("https://scrumguides.org/scrum-guide.html").join("")).toBe(
      "https://scrumguides.org/scrum-guide.html",
    );
    expect(splitLongWord("https://scrumguides.org/scrum-guide.html").length).toBeGreaterThan(1);
  });
});

describe("pdfTextDeep et les fichiers", () => {
  it("ne touche pas aux chemins de stockage", () => {
    const files = [{ path: "u/r/schéma 🚀.png", name: "schéma 🚀.png" }];
    expect(pdfTextDeep({ title: "🚀 A", files }).files).toBe(files);
  });
});
