import { StyleSheet, Text, View } from "@react-pdf/renderer";

import { PDF_DISPLAY, PDF_FONT } from "@/lib/pdf/document-fonts";

/**
 * Mise en page commune des PDF (cours, progression, sujets, grilles) : papier blanc, encre presque
 * noire, une seule couleur, la lavande foncée de Marelle, lisible imprimée en noir et blanc. Aucune
 * information ne repose sur la couleur seule.
 */
export const PDF_COLORS = {
  ink: "#17161c",
  mute: "#5f5c6b",
  lav: "#5a46c9",
  tint: "#efecff",
  soft: "#f5f3fd",
  line: "#e2dfec",
  rule: "#cfcae0",
} as const;

/** Marges : 2 cm sur les côtés, de la place en haut et en bas pour l'en-tête et le pied courants. */
export const PAGE_MARGIN = 56;

export const pdfBase = StyleSheet.create({
  page: {
    paddingTop: 62,
    paddingBottom: 58,
    paddingHorizontal: PAGE_MARGIN,
    fontFamily: PDF_FONT,
    fontSize: 10.5,
    lineHeight: 1.45,
    color: PDF_COLORS.ink,
  },
  display: { fontFamily: PDF_DISPLAY, fontWeight: 800, letterSpacing: -0.2, lineHeight: 1.12 },
  kicker: { fontSize: 9, fontWeight: 600, color: PDF_COLORS.lav, marginBottom: 4 },
  muted: { color: PDF_COLORS.mute },
  running: {
    position: "absolute",
    top: 26,
    left: PAGE_MARGIN,
    right: PAGE_MARGIN,
    fontSize: 8,
    color: PDF_COLORS.mute,
  },
  // Placé depuis le haut (A4 : 842 pt) : avec l'interligne de la page, un texte calculé
  // (« page 3 sur 14 ») accroché par `bottom` sort de la page et disparaît.
  footer: {
    position: "absolute",
    top: 806,
    left: PAGE_MARGIN,
    right: PAGE_MARGIN,
    fontSize: 8,
    color: PDF_COLORS.mute,
  },
  /** Étiquette en pastille (« Cours », « Note de groupe ») : bordée, lisible sans couleur. */
  tag: {
    fontSize: 7.5,
    fontWeight: 600,
    color: PDF_COLORS.lav,
    borderWidth: 0.8,
    borderColor: PDF_COLORS.lav,
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingTop: 2,
    paddingBottom: 1,
    lineHeight: 1,
  },
});

/**
 * En-tête répété en haut des pages : à gauche la matière, à droite le repère du moment. Masqué sur
 * les pages listées dans `hideOn` (une couverture porte déjà ces informations).
 */
export function RunningHeader({
  left,
  right,
  hideOn = [],
}: {
  left: string;
  right?: string;
  hideOn?: number[];
}) {
  // Deux textes simples : une boîte calculée (`View` avec `render`) répétée sur des dizaines de
  // pages fait planter le moteur PDF (« unsupported number: 4.24e+22 »).
  return (
    <>
      <Text
        style={pdfBase.running}
        fixed
        render={({ pageNumber }) => (hideOn.includes(pageNumber) ? "" : left)}
      />
      <Text
        style={[pdfBase.running, { textAlign: "right" }]}
        fixed
        render={({ pageNumber }) => (hideOn.includes(pageNumber) ? "" : (right ?? ""))}
      />
    </>
  );
}

/** Pied répété : un repère à gauche, « page 3 sur 14 » à droite. */
export function PageFooter({ left }: { left: string }) {
  return (
    <>
      <Text style={pdfBase.footer} fixed>
        {left}
      </Text>
      <Text
        style={[pdfBase.footer, { textAlign: "right" }]}
        fixed
        render={({ pageNumber, totalPages }) => `page ${pageNumber} sur ${totalPages}`}
      />
    </>
  );
}

/** Rangée « libellé : valeur » des blocs d'identité (couvertures, en-têtes de document). */
export function IdentityGrid({
  rows,
  columns = 3,
}: {
  rows: [string, string | null | undefined][];
  columns?: number;
}) {
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 14 }}>
      {shown.map(([label, value]) => (
        <View
          key={label}
          style={{ width: `${100 / columns}%`, paddingRight: 10, marginBottom: 6 }}
          wrap={false}
        >
          <Text style={{ fontSize: 7.5, color: PDF_COLORS.mute }}>{label}</Text>
          <Text style={{ fontSize: 10, fontWeight: 600 }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

/** « 4 décembre 2026 » (date seule, stockée en UTC). */
export const pdfLongDate = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", {
        timeZone: "UTC",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

/** « jeu. 4 déc. » (date seule, stockée en UTC). */
export const pdfShortDate = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", {
        timeZone: "UTC",
        weekday: "short",
        day: "numeric",
        month: "short",
      })
    : null;
