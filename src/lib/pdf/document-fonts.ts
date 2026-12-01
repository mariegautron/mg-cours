import { Font } from "@react-pdf/renderer";

import {
  DISPLAY_EXTRABOLD,
  INTER_BOLD,
  INTER_BOLD_ITALIC,
  INTER_ITALIC,
  INTER_REGULAR,
  INTER_SEMIBOLD,
  MONO_REGULAR,
} from "@/lib/pdf/document-fonts-data";

/**
 * Polices intégrées des PDF (cours, évaluations, grilles, progression, résultats). Les polices de
 * base du PDF (Helvetica) ne savent écrire que l'alphabet latin : flèches, ≥, ≠, ✓ sortaient en
 * caractères parasites. Famille distincte de « Inter » des factures (PDF/A, réglée à part).
 */
export const PDF_FONT = "PdfInter";
/** Code : chasse fixe, avec repli sur Inter pour un symbole absent. */
export const PDF_MONO = ["PdfMono", PDF_FONT];
/** Titres (Bricolage Grotesque 800, celle de l'appli), avec repli sur Inter hors alphabet latin. */
export const PDF_DISPLAY = ["PdfDisplay", PDF_FONT];

/** Coupures possibles d'un mot : aucune, sauf au-delà de 24 caractères. */
export function splitLongWord(word: string): string[] {
  if (word.length <= 24) return [word];
  const parts = word.split(/(?<=[/.\-_?=&#])/);
  return parts.flatMap((p) => (p.length <= 24 ? [p] : (p.match(/.{1,20}/g) ?? [p])));
}

let registered = false;

export function registerPdfFonts(): void {
  if (registered) return;
  registered = true;
  Font.register({
    family: PDF_FONT,
    fonts: [
      { src: INTER_REGULAR, fontWeight: 400 },
      { src: INTER_ITALIC, fontWeight: 400, fontStyle: "italic" },
      { src: INTER_SEMIBOLD, fontWeight: 600 },
      { src: INTER_BOLD, fontWeight: 700 },
      { src: INTER_BOLD_ITALIC, fontWeight: 700, fontStyle: "italic" },
    ],
  });
  Font.register({ family: "PdfMono", src: MONO_REGULAR });
  Font.register({ family: "PdfDisplay", src: DISPLAY_EXTRABOLD, fontWeight: 800 });
  // Pas de césure à l'anglaise au milieu des mots français ; un mot très long (adresse web) se
  // coupe après une barre, un point ou un tiret plutôt que de sortir de la page.
  Font.registerHyphenationCallback(splitLongWord);
}

registerPdfFonts();
