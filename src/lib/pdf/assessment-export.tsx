import { formatNumber } from "@/lib/format";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import type { ProjectContext, QcmPlan, QcmTheme } from "@/lib/assessments/export";
import { formatMinutes } from "@/lib/modules/activity";
import { dueLabel } from "@/lib/modules/espace";
import { MarkdownPdf, type ImageMap } from "@/lib/pdf/markdown-view";
import { PageFooter, PDF_COLORS as C, pdfBase, RunningHeader } from "@/lib/pdf/theme";

const styles = StyleSheet.create({
  kicker: { ...pdfBase.kicker },
  title: { fontSize: 20, marginBottom: 4 },
  sub: { color: C.mute, marginBottom: 12, fontSize: 9.5 },
  h2: {
    fontSize: 12.5,
    marginTop: 14,
    marginBottom: 5,
    paddingBottom: 2,
    borderBottomWidth: 0.8,
    borderBottomColor: C.rule,
  },
  // Bandeau des modalités : cases bordées, lisibles imprimées en noir et blanc.
  strip: {
    flexDirection: "row",
    borderWidth: 0.8,
    borderColor: C.rule,
    borderRadius: 4,
    marginTop: 6,
    marginBottom: 6,
  },
  stripCell: { flex: 1, paddingVertical: 6, paddingHorizontal: 8 },
  stripLabel: { fontSize: 7.5, color: C.mute },
  stripValue: { fontSize: 10, fontWeight: 600 },
  criterion: { paddingVertical: 6, borderBottomWidth: 0.6, borderBottomColor: C.line },
  label: { fontWeight: 700, marginBottom: 2 },
  level: { flexDirection: "row", marginTop: 2, paddingLeft: 8, fontSize: 10 },
  levelPoints: { width: 44, fontWeight: 700 },
  ref: { color: C.mute, fontSize: 9, marginTop: 2 },
});

interface Context {
  moduleName: string;
  title: string;
  type: string | null;
  date: string | null;
  durationMinutes: number | null;
  teacherName: string;
  /** Modalités : où rendre, heure (rendu ou passage), note de groupe ou individuelle. */
  whereToSubmit?: string | null;
  time?: string | null;
  groupGrade?: boolean;
}

/** En-tête commun : repère en lavande, titre, ligne de contexte ; en-tête et pied courants. */
function DocHead({ context, what, sub }: { context: Context; what: string; sub?: string }) {
  return (
    <>
      <RunningHeader left={context.moduleName} right={`${what} · ${context.title}`} hideOn={[1]} />
      <Text style={styles.kicker}>
        {what} · {context.moduleName}
      </Text>
      <Text style={[pdfBase.display, styles.title]}>{context.title}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </>
  );
}

/** Ligne de contexte : type, date, durée. */
const contextLine = (c: Context) =>
  [
    c.type,
    c.date ? dueLabel(c.date, null) : null,
    c.durationMinutes ? formatMinutes(c.durationMinutes) : null,
  ]
    .filter(Boolean)
    .join(" · ");

/** Sujet remis aux étudiant·es : objectif, consigne, rendu attendu, ce qui est évalué. */
export function SubjectDocument({
  context,
  sections,
  plan,
  images,
}: {
  context: Context;
  sections: { heading: string; text: string }[];
  /** Images jointes au sujet et citées dans le texte (nom de fichier → image). */
  images?: ImageMap;
  /** Déroulement du QCM (durée, thèmes, barème) : jamais les questions. */
  plan?: QcmPlan | null;
}) {
  return (
    <Document title={`Sujet — ${context.title}`} author={context.teacherName} language="fr">
      <Page size="A4" style={pdfBase.page}>
        <DocHead context={context} what="Sujet" />
        <View style={styles.strip} wrap={false}>
          {(
            [
              ["Date", context.date ? dueLabel(context.date, context.time ?? null) : null],
              ["Durée", context.durationMinutes ? formatMinutes(context.durationMinutes) : null],
              ["Rendu", context.whereToSubmit?.trim() || null],
              [
                "Note",
                context.groupGrade === undefined
                  ? null
                  : context.groupGrade
                    ? "De groupe"
                    : "Individuelle",
              ],
            ] as [string, string | null][]
          )
            .filter((cell): cell is [string, string] => !!cell[1])
            .map(([label, value], i) => (
              <View
                key={label}
                style={[
                  styles.stripCell,
                  i > 0 ? { borderLeftWidth: 0.8, borderLeftColor: C.rule } : {},
                ]}
              >
                <Text style={styles.stripLabel}>{label}</Text>
                <Text style={styles.stripValue}>{value}</Text>
              </View>
            ))}
        </View>
        {sections.map((s) => (
          <View key={s.heading}>
            <Text style={[pdfBase.display, styles.h2]} minPresenceAhead={50}>
              {s.heading}
            </Text>
            <MarkdownPdf source={s.text} images={images} />
          </View>
        ))}
        {plan ? (
          <View>
            <Text style={[pdfBase.display, styles.h2]} minPresenceAhead={80}>
              Déroulement du QCM
            </Text>
            {plan.durationMinutes ? (
              <Text>Durée : {formatMinutes(plan.durationMinutes)}</Text>
            ) : null}
            {plan.instructions ? <MarkdownPdf source={plan.instructions} /> : null}
            {plan.themes.length ? (
              <View style={{ marginTop: 4 }}>
                <Text style={styles.label}>Thèmes tirés au sort</Text>
                {plan.themes.map((t) => (
                  <Text key={t.label}>
                    {"• "}
                    {t.label} — {t.count} question{t.count > 1 ? "s" : ""},{" "}
                    {formatNumber(t.pointsEach)} pt
                    {t.pointsEach > 1 ? "s" : ""} chacune ({formatNumber(t.count * t.pointsEach)} pt
                    {t.count * t.pointsEach > 1 ? "s" : ""})
                  </Text>
                ))}
                <Text style={{ marginTop: 3 }}>
                  Total : {formatNumber(plan.totalPoints)} points
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <PageFooter left={context.teacherName || context.moduleName} />
      </Page>
    </Document>
  );
}

/** Correction type du QCM : par thème, chaque question avec ses bonnes réponses et son corrigé. */
export function QcmCorrectionDocument({
  context,
  themes,
}: {
  context: Context;
  themes: QcmTheme[];
}) {
  return (
    <Document
      title={`Correction type — ${context.title}`}
      author={context.teacherName}
      language="fr"
    >
      {/* Une page de départ par thème : une seule page logique très longue est lente à mettre en
          page (au-delà de la limite de la fonction). */}
      {themes.map((theme, t) => (
        <Page key={theme.label} size="A4" style={pdfBase.page}>
          {t === 0 ? (
            <DocHead context={context} what="Correction type" sub={contextLine(context)} />
          ) : (
            <RunningHeader left={context.moduleName} right={`Correction type · ${context.title}`} />
          )}
          <View>
            <Text style={[pdfBase.display, styles.h2]} minPresenceAhead={80}>
              {theme.label}
            </Text>
            {theme.questions.map((q, i) => (
              <View key={q.id} style={styles.criterion}>
                <Text style={styles.label} minPresenceAhead={80}>
                  {i + 1}. {q.name}
                </Text>
                <MarkdownPdf source={q.statement} />
                {q.type === "numerical" && q.numericValue !== null ? (
                  <Text style={styles.level}>
                    Réponse attendue : {formatNumber(q.numericValue)}
                    {q.numericTolerance ? ` (à ± ${formatNumber(q.numericTolerance)} près)` : ""}
                  </Text>
                ) : (
                  q.choices.map((c, j) => (
                    <View key={j} style={styles.level}>
                      <Text style={styles.levelPoints}>{c.fraction > 0 ? "Juste" : "Faux"}</Text>
                      <Text style={{ flex: 1 }}>
                        {c.text}
                        {c.feedback ? ` — ${c.feedback}` : ""}
                      </Text>
                    </View>
                  ))
                )}
                {q.generalFeedback ? (
                  <View style={{ marginTop: 3 }}>
                    <Text style={styles.ref}>
                      {q.choices.length ? "Corrigé" : "Réponse attendue"}
                    </Text>
                    <MarkdownPdf source={q.generalFeedback} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
          <PageFooter left={context.teacherName || context.moduleName} />
        </Page>
      ))}
    </Document>
  );
}

/** Contexte du projet, commun au jalon et à l'oral : l'école comprend ainsi d'où viennent les sujets. */
export function ProjectContextDocument({
  context,
  project,
}: {
  context: Context;
  project: ProjectContext;
}) {
  return (
    <Document
      title={`Contexte du projet — ${project.title}`}
      author={context.teacherName}
      language="fr"
    >
      <Page size="A4" style={pdfBase.page}>
        <DocHead context={{ ...context, title: project.title }} what="Contexte du projet" />
        {project.briefMd ? (
          <View>
            <Text style={[pdfBase.display, styles.h2]} minPresenceAhead={50}>
              Brief du client
            </Text>
            <MarkdownPdf source={project.briefMd} />
          </View>
        ) : null}
        {project.clientContextMd ? (
          <View>
            <Text style={[pdfBase.display, styles.h2]} minPresenceAhead={50}>
              Contexte du client
            </Text>
            <MarkdownPdf source={project.clientContextMd} />
          </View>
        ) : null}
        {project.milestones.length ? (
          <View>
            <Text style={[pdfBase.display, styles.h2]} minPresenceAhead={60}>
              Jalons du projet
            </Text>
            {project.milestones.map((m) => (
              <Text key={m.title} style={{ marginBottom: 2 }}>
                {"• "}
                {m.title}
                {m.sessionNumber ? ` — séance ${m.sessionNumber}` : ""}
                {m.date ? `, ${dueLabel(m.date, m.time)}` : ""}
              </Text>
            ))}
          </View>
        ) : null}
        {project.mails.length ? (
          <View>
            <Text style={[pdfBase.display, styles.h2]} minPresenceAhead={60}>
              Mails du client
            </Text>
            {project.mails.map((mail, i) => (
              // Un mail plus long qu'une page se coupe au lieu d'être tronqué en bas de page.
              <View key={i} style={styles.criterion}>
                <Text style={styles.label} minPresenceAhead={40}>
                  {mail.title}
                  {mail.sessionNumber ? ` — envoyé en séance ${mail.sessionNumber}` : ""}
                  {mail.date ? ` (${dueLabel(mail.date, null)})` : ""}
                </Text>
                <MarkdownPdf source={mail.body} />
              </View>
            ))}
          </View>
        ) : null}
        <PageFooter left={context.teacherName || context.moduleName} />
      </Page>
    </Document>
  );
}
