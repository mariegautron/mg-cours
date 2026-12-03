import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { calculateDuration, formatDuration } from "@/lib/modules/course-duration";
import { MarkdownPdf, type ImageMap } from "@/lib/pdf/markdown-view";
import {
  PageFooter,
  PDF_COLORS as C,
  pdfBase,
  pdfLongDate,
  pdfShortDate,
  RunningHeader,
} from "@/lib/pdf/theme";

const styles = StyleSheet.create({
  // Couverture
  coverPage: { ...pdfBase.page, paddingTop: 90 },
  hop: { flexDirection: "row", flexWrap: "wrap", marginBottom: 34 },
  hopCell: {
    width: 26,
    height: 26,
    marginRight: 5,
    marginBottom: 5,
    borderWidth: 1.6,
    borderColor: C.lav,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  hopText: { fontSize: 10, color: C.lav, paddingTop: 2 },
  coverKicker: { fontSize: 10, fontWeight: 600, color: C.lav, marginBottom: 8 },
  coverTitle: { fontSize: 30, marginBottom: 8 },
  coverSub: { fontSize: 13, color: C.mute, marginBottom: 26 },
  idRow: {
    flexDirection: "row",
    borderBottomWidth: 0.6,
    borderBottomColor: C.line,
    paddingVertical: 5,
    fontSize: 10,
  },
  idLabel: { width: "36%", color: C.mute },
  tocTitle: { fontSize: 13, marginTop: 30, marginBottom: 6 },
  tocRow: {
    flexDirection: "row",
    paddingVertical: 3.5,
    borderBottomWidth: 0.6,
    borderBottomColor: C.line,
    borderStyle: "dotted",
  },
  tocNum: { width: 26, fontWeight: 700, color: C.lav },
  // Séance
  head: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  num: {
    width: 40,
    height: 40,
    backgroundColor: C.lav,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  numText: { fontSize: 20, color: "#fff", paddingTop: 2 },
  title: { fontSize: 18 },
  meta: { fontSize: 9, color: C.mute, marginTop: 3 },
  box: {
    flexDirection: "row",
    backgroundColor: C.soft,
    borderRadius: 4,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginBottom: 16,
  },
  boxLabel: { fontSize: 8, fontWeight: 700, color: C.lav, marginBottom: 2 },
  li: { flexDirection: "row", marginBottom: 1.5 },
  bullet: { width: 10, color: C.lav },
  // Fiche
  resource: { marginTop: 6, marginBottom: 10 },
  resHead: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderBottomWidth: 1.5,
    borderBottomColor: C.ink,
    paddingBottom: 3,
    marginBottom: 7,
  },
  resTitle: { fontSize: 13, flex: 1, paddingRight: 8 },
  p: { marginBottom: 5 },
});

export interface ExportResource {
  title: string;
  description: string | null;
  content: string | null;
  url: string | null;
  /** Images de la fiche (nom de fichier → URI de données), chargées par la route. */
  images?: ImageMap;
  /** Fichiers joints qui ne sont pas des images du texte (PDF, diapos…) : leur nom seulement. */
  attachments?: string[];
  /** Corrigé de la séance (exports pour l'école) : placé après les fiches, avec son étiquette. */
  answerKey?: boolean;
}

export interface ExportCourse {
  number: number;
  title: string;
  sessionDate: string | null;
  startTime?: string | null;
  endTime?: string | null;
  slidesUrl?: string | null;
  objectives: string[];
  material: string | null;
  /** Dernière modification des fiches de la séance (ISO). */
  updatedAt?: string | null;
  resources: ExportResource[];
}

export interface ExportModule {
  name: string;
  ycode: string | null;
  schoolName: string | null;
  level: string | null;
  year: number;
  /** « 2026-2027 » ; à défaut, l'année du module. */
  schoolYear?: string;
  teacherName: string;
}

/** « 09:00 » → « 9 h », « 12:30 » → « 12 h 30 ». */
const hour = (t: string) => {
  const [h, m] = t.split(":");
  return `${Number(h)} h${m && m !== "00" ? ` ${m}` : ""}`;
};

/** Frise de cases numérotées (la marelle) : la séance du PDF est pleine. */
function Hopscotch({ count, current }: { count: number; current?: number }) {
  if (count < 1 || count > 24) return null;
  return (
    <View style={styles.hop}>
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
        <View key={n} style={[styles.hopCell, n === current ? { backgroundColor: C.lav } : {}]}>
          <Text style={[pdfBase.display, styles.hopText, n === current ? { color: "#fff" } : {}]}>
            {n}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Couverture : matière, année scolaire, enseignante, classe, mise à jour ; sommaire si plusieurs séances. */
function CoverPage({
  mod,
  subtitle,
  updatedAt,
  courses,
  current,
  total,
}: {
  mod: ExportModule;
  subtitle: string;
  updatedAt: string | null | undefined;
  /** Sommaire (PDF unique). */
  courses?: ExportCourse[];
  current?: number;
  total: number;
}) {
  const rows: [string, string | null][] = [
    ["Enseignante", mod.teacherName || null],
    ["École", mod.schoolName],
    ["Groupe / classe", mod.level],
    ["YCODE", mod.ycode],
    ["Dernière mise à jour", pdfLongDate(updatedAt ?? null)],
  ];
  return (
    <Page size="A4" style={styles.coverPage}>
      <Hopscotch count={total} current={current} />
      <Text style={styles.coverKicker}>
        Support de cours · {mod.schoolYear ?? String(mod.year)}
      </Text>
      <Text style={[pdfBase.display, styles.coverTitle]}>{mod.name}</Text>
      <Text style={styles.coverSub}>{subtitle}</Text>
      {rows.map(([label, value]) =>
        value ? (
          <View key={label} style={styles.idRow}>
            <Text style={styles.idLabel}>{label}</Text>
            <Text style={{ flex: 1 }}>{value}</Text>
          </View>
        ) : null,
      )}
      {courses && courses.length > 1 ? (
        <View>
          <Text style={[pdfBase.display, styles.tocTitle]} minPresenceAhead={60}>
            Séances
          </Text>
          {courses.map((c) => (
            <View key={c.number} style={styles.tocRow} wrap={false}>
              <Text style={styles.tocNum}>{c.number}</Text>
              <Text style={{ flex: 1, paddingRight: 8 }}>{c.title}</Text>
              <Text style={pdfBase.muted}>{pdfShortDate(c.sessionDate) ?? ""}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Page>
  );
}

function ResourceView({ r }: { r: ExportResource }) {
  return (
    <View style={styles.resource}>
      <View style={styles.resHead} minPresenceAhead={50}>
        <Text style={[pdfBase.display, styles.resTitle]}>{r.title}</Text>
        {r.answerKey ? <Text style={pdfBase.tag}>Corrigé</Text> : null}
      </View>
      {r.description ? <Text style={[styles.p, pdfBase.muted]}>{r.description}</Text> : null}
      {r.url ? <Text style={[styles.p, pdfBase.muted]}>{r.url}</Text> : null}
      {r.content ? <MarkdownPdf source={r.content} images={r.images} /> : null}
      {r.attachments?.length ? (
        <Text style={[styles.p, pdfBase.muted, { fontSize: 9 }]}>
          Fichiers joints : {r.attachments.join(", ")}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Une séance : une page de départ avec sa première fiche, puis une page de départ par fiche.
 * Sans notes d'animation ni d'évaluation : les fiches arrivent déjà filtrées (`toExportCourses`).
 */
function CoursePages({ mod, course }: { mod: ExportModule; course: ExportCourse }) {
  const date = pdfLongDate(course.sessionDate);
  const duration = calculateDuration(course.startTime ?? null, course.endTime ?? null);
  const meta = [
    course.startTime
      ? `${hour(course.startTime)}${course.endTime ? ` – ${hour(course.endTime)}` : ""}`
      : null,
    duration ? formatDuration(duration) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const header = (
    <RunningHeader left={mod.name} right={`Séance ${course.number}${date ? ` · ${date}` : ""}`} />
  );
  const footer = <PageFooter left={mod.teacherName || mod.name} />;
  return (
    <>
      <Page size="A4" style={pdfBase.page}>
        {header}
        <View style={styles.head}>
          <View style={styles.num}>
            <Text style={[pdfBase.display, styles.numText]}>{course.number}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[pdfBase.display, styles.title]}>{course.title}</Text>
            {date || meta ? (
              <Text style={styles.meta}>{[date, meta].filter(Boolean).join(" · ")}</Text>
            ) : null}
          </View>
        </View>

        {course.objectives.length || course.material || course.slidesUrl ? (
          <View style={styles.box}>
            {course.objectives.length ? (
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.boxLabel}>Objectifs</Text>
                {course.objectives.map((o, i) => (
                  <View key={i} style={styles.li} wrap={false}>
                    <Text style={styles.bullet}>•</Text>
                    <Text style={{ flex: 1 }}>{o}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {course.material || course.slidesUrl ? (
              <View style={{ width: course.objectives.length ? "36%" : "100%" }}>
                {course.material ? (
                  <View style={{ marginBottom: 4 }}>
                    <Text style={styles.boxLabel}>Matériel nécessaire</Text>
                    <Text>{course.material}</Text>
                  </View>
                ) : null}
                {course.slidesUrl ? (
                  <View>
                    <Text style={styles.boxLabel}>Diapositives</Text>
                    <Text style={{ fontSize: 9 }}>{course.slidesUrl}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {course.resources.slice(0, 1).map((r, i) => (
          <ResourceView key={i} r={r} />
        ))}
        {footer}
      </Page>
      {/* Une page de départ par fiche : le temps de mise en page croît bien plus vite que le
        nombre de pages d'une même page logique (180 pages : 9 s ainsi, 73 s d'un seul tenant,
        au-delà de la limite de 60 s de la fonction). */}
      {course.resources.slice(1).map((r, i) => (
        <Page key={i} size="A4" style={pdfBase.page}>
          {header}
          <ResourceView r={r} />
          {footer}
        </Page>
      ))}
    </>
  );
}

/** PDF d'une seule séance. */
export function CourseDocument({
  mod,
  course,
  total,
}: {
  mod: ExportModule;
  course: ExportCourse;
  /** Nombre de séances du module, pour la frise de la couverture. */
  total?: number;
}) {
  return (
    <Document
      title={`${mod.name} — Séance ${course.number}`}
      author={mod.teacherName}
      language="fr"
    >
      <CoverPage
        mod={mod}
        subtitle={`Séance ${course.number} · ${course.title}`}
        updatedAt={course.updatedAt}
        current={course.number}
        total={total ?? 0}
      />
      <CoursePages mod={mod} course={course} />
    </Document>
  );
}

/** PDF unique regroupant toutes les séances du module, avec un sommaire en couverture. */
export function ModuleCoursesDocument({
  mod,
  courses,
}: {
  mod: ExportModule;
  courses: ExportCourse[];
}) {
  return (
    <Document title={`${mod.name} — Cours`} author={mod.teacherName} language="fr">
      <CoverPage
        mod={mod}
        subtitle={[`${courses.length} séance${courses.length > 1 ? "s" : ""}`, mod.level]
          .filter(Boolean)
          .join(" · ")}
        updatedAt={courses
          .map((c) => c.updatedAt ?? "")
          .sort()
          .at(-1)}
        courses={courses}
        total={courses.length}
      />
      {courses.map((c) => (
        <CoursePages key={c.number} mod={mod} course={c} />
      ))}
    </Document>
  );
}
