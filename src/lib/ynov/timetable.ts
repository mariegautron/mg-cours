/**
 * Retire d'un texte de séance son déroulé minuté (« 13:00–13:05 · Accueil », « 9h30 - 10h : TP »).
 * La progression suit la trame de l'école : des modalités d'animation, pas un emploi du temps.
 * Une ligne horodatée part avec ses sous-lignes plus indentées ; un titre (« ## Déroulé (120 min) »,
 * « **Déroulé** ») qui n'a plus rien sous lui part aussi. Le reste du texte est gardé tel quel.
 */

const MARKER = String.raw`(?:[-*+•]\s+|\d+[.)]\s+)?`;
/** « 13:00 » (avec ou sans plage), ou « 9h30 », ou une plage « 9h – 10h ». */
const TIMED = new RegExp(
  String.raw`^\s*${MARKER}(?:\*\*)?(?:\d{1,2}:\d{2}|\d{1,2}\s?h\s?\d{2}|\d{1,2}\s?h\s?\d{0,2}\s*(?:[–—-]|à)\s*\d{1,2}\s?h)`,
  "i",
);
const HEADING = /^\s*(?:#{1,6}\s+\S|\*\*[^*]+\*\*\s*:?\s*$)/;

const indent = (line: string) => line.length - line.trimStart().length;

export function withoutTimetable(text: string | null): string | null {
  if (!text) return text;
  const lines = text.split("\n");
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!TIMED.test(lines[i])) {
      kept.push(lines[i]);
      continue;
    }
    // Titre juste au-dessus du déroulé (« **Déroulé** ») : il part avec lui.
    const last = kept.findLastIndex((l) => l.trim());
    if (last >= 0 && HEADING.test(kept[last])) kept.splice(last);
    // Sous-lignes de ce créneau : plus indentées, jusqu'à la prochaine ligne au même niveau.
    const level = indent(lines[i]);
    while (i + 1 < lines.length && lines[i + 1].trim() && indent(lines[i + 1]) > level) i++;
  }
  // Titres restés sans contenu (jusqu'au titre suivant ou la fin).
  const out = kept.filter((line, i) => {
    if (!HEADING.test(line)) return true;
    const next = kept.slice(i + 1).find((l) => l.trim());
    return next !== undefined && !HEADING.test(next);
  });
  return (
    out
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim() || null
  );
}
