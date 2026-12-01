/**
 * Texte prêt pour les polices des PDF (`document-fonts.ts`) : les emoji n'existent pas dans ces
 * polices. Les plus courants (souvent dans les pages importées de Notion) deviennent un symbole
 * équivalent ; les autres sont retirés sans laisser d'espace en trop.
 */

/** Plages couvertes par les polices intégrées (mêmes plages que le sous-ensemble généré). */
const COVERED = /[\u0009\u000A\u000D -~ -ſƒȘ-țˆ-˜ -⁯€℀-⅏←-⇿∀-⋿■-◿☀-⛿✀-➿]/u;

const REPLACEMENTS: Record<string, string> = {
  "✅": "✓",
  "✔": "✓",
  "☑": "✓",
  "✖": "✗",
  "❌": "✗",
  "✘": "✗",
  "❎": "✗",
  "➡": "→",
  "👉": "→",
  "⬅": "←",
  "⬆": "↑",
  "⬇": "↓",
  "⭐": "★",
  "🌟": "★",
  "❗": "!",
  "❓": "?",
  "☐": "□",
  "🔴": "●",
  "🟢": "●",
  "🟡": "●",
  "🟠": "●",
  "🔵": "●",
};

/** Sélecteurs de variante, liaison, teintes de peau : invisibles, retirés sans compter. */
const INVISIBLE = /[︎️‍\u{1F3FB}-\u{1F3FF}⃣]/gu;

export function pdfText(raw: string): string {
  return pdfTextCount(raw).text;
}

/** `pdfText`, avec le nombre de caractères retirés (pour le signaler à Marie). */
export function pdfTextCount(raw: string): { text: string; dropped: number } {
  let out = "";
  let dropped = 0;
  // Un emoji retiré en tête (« 🚀 Titre ») ou entre deux mots ne laisse pas d'espace en trop.
  let skipSpace = false;
  // Séquence d'emoji (« 🏃‍♀️ ») : ce qui suit une liaison fait partie de l'emoji retiré.
  for (const ch of raw.replace(/\u200D./gu, "").replace(INVISIBLE, "")) {
    const swap = REPLACEMENTS[ch];
    if (swap) out += swap;
    else if (COVERED.test(ch)) {
      if (!(skipSpace && ch === " ")) out += ch;
    } else {
      dropped++;
      skipSpace = out === "" || /[\s([«]$/.test(out);
      continue;
    }
    skipSpace = false;
  }
  return { text: out, dropped };
}

const SKIP_KEYS: ReadonlySet<string> = new Set(["files"]);

/**
 * Applique `pdfText` à toutes les chaînes d'un objet (données d'un export), sans toucher aux URI
 * de données ni aux clés `skip` (par défaut `files` : chemins de stockage, lus tels quels).
 */
export function pdfTextDeep<T>(value: T, skip: ReadonlySet<string> = SKIP_KEYS): T {
  if (typeof value === "string") {
    return (value.startsWith("data:") ? value : pdfText(value)) as T;
  }
  if (Array.isArray(value)) return value.map((v) => pdfTextDeep(v, skip)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        skip.has(k) ? v : pdfTextDeep(v, skip),
      ]),
    ) as T;
  }
  return value;
}
