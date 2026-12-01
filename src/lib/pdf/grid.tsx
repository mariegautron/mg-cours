import { formatNumber } from "@/lib/format";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import type { GridHandout, HandoutCriterion } from "@/lib/assessments/grid-handout";
import { formatMinutes } from "@/lib/modules/activity";
import { dueLabel } from "@/lib/modules/espace";
import { PageFooter, PDF_COLORS as C, pdfBase, RunningHeader } from "@/lib/pdf/theme";

const POINTS_WIDTH = 62;

const styles = StyleSheet.create({
  title: { fontSize: 20, marginBottom: 4 },
  sub: { color: C.mute, marginBottom: 10, fontSize: 9.5 },
  intro: { marginBottom: 10 },
  table: { fontSize: 9.5 },
  tr: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: C.line },
  th: {
    fontWeight: 700,
    backgroundColor: C.tint,
    paddingVertical: 4,
    paddingHorizontal: 5,
  },
  td: { paddingVertical: 5, paddingHorizontal: 5 },
  colCriterion: { width: "34%" },
  colLevels: { flex: 1 },
  colPoints: { width: POINTS_WIDTH, textAlign: "right" },
  axis: {
    flexDirection: "row",
    backgroundColor: C.soft,
    borderBottomWidth: 0.6,
    borderBottomColor: C.line,
    marginTop: 6,
  },
  axisText: { fontWeight: 700, color: C.lav, paddingVertical: 4, paddingHorizontal: 5 },
  label: { fontWeight: 700 },
  desc: { marginTop: 2 },
  ref: { color: C.mute, fontSize: 8.5, marginTop: 2 },
  level: { flexDirection: "row", marginBottom: 2 },
  levelPoints: { width: 30, fontWeight: 700 },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 2,
    borderTopColor: C.ink,
    marginTop: 10,
    paddingTop: 5,
    fontSize: 13,
  },
  note: { marginTop: 4, color: C.mute, fontSize: 8.5 },
});

const pts = (n: number) => `${formatNumber(n)} pt${n > 1 ? "s" : ""}`;

/** Une ligne du tableau : critère, paliers, points ; jamais coupée entre deux pages. */
function CriterionRow({ c }: { c: HandoutCriterion }) {
  return (
    <View style={styles.tr} wrap={false}>
      <View style={[styles.td, styles.colCriterion]}>
        <Text style={styles.label}>
          {c.label}
          {c.isBonus ? " (bonus)" : ""}
        </Text>
        {c.description ? <Text style={styles.desc}>{c.description}</Text> : null}
        {c.reference ? <Text style={styles.ref}>Référence : {c.reference}</Text> : null}
      </View>
      <View style={[styles.td, styles.colLevels]}>
        {c.levels.length ? (
          c.levels.map((l) => (
            <View key={l.points} style={styles.level}>
              <Text style={styles.levelPoints}>{formatNumber(l.points)}</Text>
              <Text style={{ flex: 1 }}>{l.description}</Text>
            </View>
          ))
        ) : (
          <Text style={pdfBase.muted}>—</Text>
        )}
      </View>
      <Text style={[styles.td, styles.colPoints, { fontWeight: 700 }]}>
        {c.isBonus ? `jusqu’à +${formatNumber(c.max)}` : pts(c.max)}
      </Text>
    </View>
  );
}

/** Grille de correction remise aux étudiant·es : aucune note, aucun commentaire (US-91). */
export function GridHandoutDocument({ handout }: { handout: GridHandout }) {
  const { context } = handout;
  const title = context?.assessmentTitle ?? handout.gridName;
  const moduleName = context?.moduleName ?? handout.gridName;
  return (
    <Document language="fr" title={`Grille d’évaluation — ${title}`}>
      <Page size="A4" style={pdfBase.page}>
        <RunningHeader left={moduleName} right={`Critères · ${title}`} hideOn={[1]} />
        <Text style={pdfBase.kicker}>
          Critères et barème{context?.moduleName ? ` · ${context.moduleName}` : ""}
        </Text>
        <Text style={[pdfBase.display, styles.title]}>{title}</Text>
        <Text style={styles.sub}>
          {[
            context?.date ? dueLabel(context.date, null) : null,
            context?.durationMinutes ? formatMinutes(context.durationMinutes) : null,
            `Barème sur ${formatNumber(handout.maxScore)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {handout.description ? <Text style={styles.intro}>{handout.description}</Text> : null}

        <View style={styles.table}>
          {/* En-tête répété en haut de chaque page où le tableau continue. */}
          <View style={[styles.tr, { borderBottomWidth: 1.2, borderBottomColor: C.lav }]} fixed>
            <Text style={[styles.th, styles.colCriterion]}>Critère</Text>
            <Text style={[styles.th, styles.colLevels]}>Ce qui est attendu, par palier</Text>
            <Text style={[styles.th, styles.colPoints]}>Points</Text>
          </View>
          {handout.axes.map((axis, i) => (
            <View key={axis.label ?? `none-${i}`}>
              {handout.hasAxes ? (
                <View style={styles.axis} minPresenceAhead={50} wrap={false}>
                  <Text style={[styles.axisText, { flex: 1 }]}>
                    {axis.label ?? "Autres critères"}
                  </Text>
                  <Text style={[styles.axisText, { textAlign: "right" }]}>
                    {pts(axis.max)}
                    {axis.bonusMax > 0 ? ` + bonus jusqu’à ${formatNumber(axis.bonusMax)}` : ""}
                  </Text>
                </View>
              ) : null}
              {axis.criteria.map((c) => (
                <CriterionRow key={c.label} c={c} />
              ))}
            </View>
          ))}
        </View>

        <View style={styles.total} wrap={false}>
          <Text style={pdfBase.display}>Total</Text>
          <Text style={pdfBase.display}>{formatNumber(handout.maxScore)} points</Text>
        </View>
        {handout.maxScore !== 20 ? (
          <Text style={styles.note}>
            La note est ramenée sur 20 et arrondie au demi-point supérieur.
          </Text>
        ) : null}
        {handout.bonusMax > 0 ? (
          <Text style={styles.note}>
            Les bonus s’ajoutent au total, dans la limite de 20 sur 20.
          </Text>
        ) : null}
        <PageFooter left={moduleName} />
      </Page>
    </Document>
  );
}
