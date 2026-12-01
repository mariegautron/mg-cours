import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { calculateDuration, formatDuration } from "@/lib/modules/course-duration";
import { MarkdownPdf } from "@/lib/pdf/markdown-view";
import {
  IdentityGrid,
  PageFooter,
  PDF_COLORS as C,
  pdfBase,
  pdfLongDate,
  RunningHeader,
} from "@/lib/pdf/theme";
import type { OutlineContent, OutlineSession } from "@/lib/ynov/outline";

/*
 * Progression pédagogique, sur la trame YNOV : mêmes intitulés, dans le même ordre (« SEANCE n° »,
 * « Descriptif d'une phase de face à face intervenant », « Titre de la séance »…). L'école vérifie
 * cette trame : on n'en change que la place sur la page et la typographie.
 */

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderBottomWidth: 2.5,
    borderBottomColor: C.lav,
    paddingBottom: 6,
    marginBottom: 12,
  },
  title: { fontSize: 20 },
  session: { marginTop: 10 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 0.8,
    borderTopColor: C.rule,
    paddingTop: 8,
    marginBottom: 6,
  },
  number: {
    fontSize: 11,
    color: "#fff",
    backgroundColor: C.lav,
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingTop: 3,
    paddingBottom: 2,
    marginRight: 10,
  },
  when: { fontSize: 9.5, fontWeight: 600 },
  phase: { fontSize: 8.5, color: C.mute },
  rubric: { flexDirection: "row", marginBottom: 5 },
  label: { width: "29%", paddingRight: 10, fontSize: 8.5, fontWeight: 600, color: C.mute },
  value: { flex: 1 },
  sessionTitle: { fontSize: 11.5, fontWeight: 700 },
  bulletRow: { flexDirection: "row", marginBottom: 1.5 },
  bullet: { width: 10, color: C.lav },
  // Couverture des attendus
  h2: { fontSize: 15, marginBottom: 4 },
  intro: { color: C.mute, marginBottom: 10, fontSize: 9.5 },
  tr: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: C.line },
  th: {
    fontSize: 7.5,
    fontWeight: 600,
    color: C.mute,
    paddingVertical: 4,
    textAlign: "center",
  },
  td: { fontSize: 9, paddingVertical: 4 },
  cell: { width: 17, alignItems: "center", justifyContent: "center" },
  dot: { width: 6.5, height: 6.5, borderRadius: 3.25, backgroundColor: C.lav },
  legend: { flexDirection: "row", alignItems: "center", marginTop: 8, fontSize: 8.5 },
});

/** « 09:00 » → « 9 h », « 12:30 » → « 12 h 30 ». */
const hour = (t: string) => {
  const [h, m] = t.split(":");
  return `${Number(h)} h${m && m !== "00" ? ` ${m}` : ""}`;
};

function whenLine(s: OutlineSession): string {
  const duration = calculateDuration(s.startTime ?? null, s.endTime ?? null);
  const time = s.startTime
    ? `${hour(s.startTime)}${s.endTime ? ` – ${hour(s.endTime)}` : ""}`
    : null;
  return [
    pdfLongDate(s.sessionDate),
    time ? `${time}${duration ? ` (${formatDuration(duration)})` : ""}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Rubrique de la trame : intitulé à gauche, contenu à droite ; le contenu long se coupe. */
function Rubric({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.rubric}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.value}>{children}</View>
    </View>
  );
}

function SessionBlock({ s }: { s: OutlineSession }) {
  const when = whenLine(s);
  return (
    <>
      {/* Une séance ne commence pas en bas de page : sans 110 pt de place, elle passe à la suite.
          Repère placé hors de la séance : son en-tête répété suit toute page qu'elle touche. */}
      <View minPresenceAhead={110} />
      <View style={styles.session}>
        {/* Répété en haut de page quand la séance continue sur la page suivante. */}
        <View style={styles.head} fixed>
          <Text style={[pdfBase.display, styles.number]}>SEANCE n°{s.number}</Text>
          <View style={{ flex: 1 }}>
            {when ? <Text style={styles.when}>{when}</Text> : null}
            <Text style={styles.phase}>Descriptif d’une phase de face à face intervenant</Text>
          </View>
        </View>
        <Rubric label="Titre de la séance">
          <Text style={styles.sessionTitle}>{s.title}</Text>
        </Rubric>
        <Rubric label="Objectifs et compétences à acquérir">
          {s.objectives.length ? (
            s.objectives.map((o, i) => (
              <View key={i} style={styles.bulletRow} wrap={false}>
                <Text style={styles.bullet}>•</Text>
                <Text style={{ flex: 1 }}>{o}</Text>
              </View>
            ))
          ) : (
            <Text style={pdfBase.muted}>—</Text>
          )}
        </Rubric>
        <Rubric label="Modalités d’animation">
          {s.animation ? (
            <MarkdownPdf source={s.animation} />
          ) : (
            <Text style={pdfBase.muted}>—</Text>
          )}
        </Rubric>
        <Rubric label="Modalités d’évaluation">
          {s.assessment ? (
            <MarkdownPdf source={s.assessment} />
          ) : (
            <Text style={pdfBase.muted}>—</Text>
          )}
        </Rubric>
        <Rubric label="Matériel nécessaire (le cas échéant)">
          {s.material ? <MarkdownPdf source={s.material} /> : <Text style={pdfBase.muted}>—</Text>}
        </Rubric>
      </View>
    </>
  );
}

/** Au-delà, les colonnes de séances deviennent trop étroites : liste à la place du tableau. */
const MATRIX_MAX_SESSIONS = 18;

type Coverage = NonNullable<OutlineContent["expectationCoverage"]>;

function CoverageMatrix({ coverage, sessions }: { coverage: Coverage; sessions: number }) {
  const numbers = Array.from({ length: sessions }, (_, i) => i + 1);
  return (
    <View>
      <View style={[styles.tr, { borderBottomColor: C.lav, borderBottomWidth: 1 }]} fixed>
        <Text style={[styles.th, { flex: 1, textAlign: "left" }]}>Attendu de l’école</Text>
        {numbers.map((n) => (
          <Text key={n} style={[styles.th, styles.cell]}>
            S{n}
          </Text>
        ))}
        <Text style={[styles.th, { width: 110, textAlign: "left", paddingLeft: 8 }]}>
          Évaluations
        </Text>
      </View>
      {coverage.map((e, i) => (
        <View key={i} style={styles.tr} wrap={false}>
          <Text style={[styles.td, { flex: 1, paddingRight: 6 }]}>{e.label}</Text>
          {numbers.map((n) => (
            <View key={n} style={styles.cell}>
              {e.sessions.includes(n) ? <View style={styles.dot} /> : null}
            </View>
          ))}
          <Text style={[styles.td, { width: 110, paddingLeft: 8 }]}>
            {e.assessments.length ? e.assessments.join(", ") : "—"}
          </Text>
        </View>
      ))}
      <View style={styles.legend}>
        <View style={[styles.dot, { marginRight: 5 }]} />
        <Text>travaillé pendant la séance (S1 = SEANCE n°1)</Text>
      </View>
    </View>
  );
}

function CoverageList({ coverage }: { coverage: Coverage }) {
  return (
    <View>
      {coverage.map((e, i) => (
        <View key={i} style={[styles.tr, { flexDirection: "column" }]} wrap={false}>
          <Text style={[styles.td, { fontWeight: 600 }]}>{e.label}</Text>
          <Text style={[styles.td, { color: C.mute, paddingTop: 0 }]}>
            Séances : {e.sessions.length ? e.sessions.join(", ") : "aucune"}
            {" · "}Évaluations : {e.assessments.length ? e.assessments.join(", ") : "aucune"}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function OutlineDocument({ content }: { content: OutlineContent }) {
  const hours = [
    content.hoursLecture != null ? `FFP ${content.hoursLecture} h` : null,
    content.hoursTd != null ? `TDP ${content.hoursTd} h` : null,
    content.hoursTp != null ? `TP ${content.hoursTp} h` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const updated = `Mise à jour le ${pdfLongDate(content.generatedAt)}`;
  const coverage = content.expectationCoverage ?? [];
  const inSessions = coverage.filter((e) => e.sessions.length).length;
  const evaluated = coverage.filter((e) => e.assessments.length).length;

  return (
    <Document
      title={`Progression pédagogique — ${content.moduleName}`}
      author={content.teacherName}
      language="fr"
    >
      {/* Les séances se suivent sans saut de page : une séance courte partage sa page. */}
      <Page size="A4" style={pdfBase.page}>
        <RunningHeader
          left={`Progression pédagogique · ${content.moduleName}`}
          right={content.ycode ?? undefined}
          hideOn={[1]}
        />
        <View style={styles.titleRow}>
          <Text style={[pdfBase.display, styles.title]}>PROGRESSION PEDAGOGIQUE</Text>
          <Text style={[pdfBase.muted, { fontSize: 8.5 }]}>{updated}</Text>
        </View>
        <IdentityGrid
          rows={[
            ["Nom et prénom du formateur", content.teacherName || "—"],
            ["Nom de la matière", content.moduleName],
            ["YCODE", content.ycode],
            ["Niveau", content.level ?? "—"],
            ["École", content.schoolName],
            ["Année scolaire", content.schoolYear ?? String(content.year)],
            ["Nombre d’heures", `${content.totalHours} h${hours ? ` (${hours})` : ""}`],
          ]}
        />
        {content.sessions.map((s) => (
          <SessionBlock key={s.number} s={s} />
        ))}
        <PageFooter left={updated} />
      </Page>

      {coverage.length ? (
        <Page size="A4" style={pdfBase.page}>
          <RunningHeader
            left={`Progression pédagogique · ${content.moduleName}`}
            right={content.ycode ?? undefined}
          />
          <Text style={[pdfBase.display, styles.h2]}>Couverture des attendus</Text>
          <Text style={styles.intro}>
            {inSessions} attendu{inSessions > 1 ? "s" : ""} sur {coverage.length} travaillé
            {inSessions > 1 ? "s" : ""} en séance, {evaluated} évalué{evaluated > 1 ? "s" : ""}.
          </Text>
          {content.sessions.length <= MATRIX_MAX_SESSIONS ? (
            <CoverageMatrix coverage={coverage} sessions={content.sessions.length} />
          ) : (
            <CoverageList coverage={coverage} />
          )}
          <PageFooter left={updated} />
        </Page>
      ) : null}
    </Document>
  );
}
