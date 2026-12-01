import { formatNumber } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import type {
  AppreciationBasis,
  BasisCriterion,
  BasisObservation,
} from "@/lib/appreciations/basis-queries";
import type { AverageLine } from "@/lib/assessments/queries";
import { OBSERVATION_TAG_LABELS } from "@/lib/notebook/notebook";

const dateFmt = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5 border-t pt-2 text-sm">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Observations({ items, empty }: { items: readonly BasisObservation[]; empty: string }) {
  if (items.length === 0) return <p className="text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((o) => (
        <li key={o.id}>
          <p className="flex flex-wrap items-center gap-x-2 text-xs">
            <time dateTime={o.sessionDate ?? o.createdAt} className="font-semibold">
              {dateFmt(o.sessionDate ?? o.createdAt)}
            </time>
            <span className="text-muted-foreground">
              {o.oralTitle ? `Oral : ${o.oralTitle}` : (o.courseTitle ?? "Hors séance")}
            </span>
            <Badge variant="outline">{OBSERVATION_TAG_LABELS[o.tag]}</Badge>
          </p>
          {o.note ? <p className="whitespace-pre-wrap">{o.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}

function criterionText(c: BasisCriterion) {
  return c.letter
    ? `${c.label} : ${c.letter}`
    : `${c.label} : ${formatNumber(c.points)}/${formatNumber(c.max)}`;
}

/**
 * « Ce que tu sais », tout déplié : notes et paliers, commentaires de correction, observations
 * (hors observations privées) et groupes.
 */
export function AppreciationBasisPanel({
  lines,
  average,
  bonusText,
  basis,
  excluded,
}: {
  lines: AverageLine[];
  average: number | null;
  bonusText: string | null;
  basis: AppreciationBasis;
  /** Copies commencées mais pas comptées : dites, jamais silencieuses. */
  excluded: { assessmentId: string; title: string; reason: "incomplete" | "rewrite" }[];
}) {
  return (
    <>
      <Block title="Notes par évaluation">
        {excluded.map((x) => (
          <p key={x.assessmentId} className="text-sun">
            {x.title} :{" "}
            {x.reason === "rewrite"
              ? "note à réécrire (une lettre a changé), pas comptée"
              : "copie incomplète, pas comptée"}
          </p>
        ))}
        {lines.length === 0 ? <p className="text-muted-foreground">Aucune note saisie.</p> : null}
        <ul className="space-y-1">
          {lines.map((l) => {
            const criteria = basis.criteria.filter((c) => c.assessmentId === l.assessmentId);
            return (
              <li key={`${l.assessmentId}-${l.kind}`}>
                <span className="flex flex-wrap justify-between gap-x-2">
                  <span>
                    {l.title}
                    <span className="text-muted-foreground">
                      {" "}
                      · {l.kind === "group" ? "groupe" : "individuelle"}
                      {l.isBonus ? " · bonus" : ` · coef. ${l.coefficient}`}
                    </span>
                  </span>
                  <strong>
                    {formatNumber(l.value)} sur {formatNumber(l.max)}
                  </strong>
                </span>
                {criteria.length > 0 ? (
                  <span className="text-muted-foreground block text-xs">
                    {criteria.map(criterionText).join(" · ")}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
        {average !== null ? (
          <p className="font-medium">
            Moyenne du module : {formatNumber(average)} sur 20{bonusText ? ` · ${bonusText}` : ""}
          </p>
        ) : null}
      </Block>

      <Block title="Commentaires de correction">
        {basis.comments.length === 0 ? (
          <p className="text-muted-foreground">Aucun commentaire de correction.</p>
        ) : null}
        <ul className="space-y-2">
          {basis.comments.map((c) => (
            <li key={`${c.assessmentId}-${c.isGroup}`}>
              <p className="font-medium">
                {c.assessmentTitle}
                {c.isGroup ? (
                  <span className="text-muted-foreground"> · copie de groupe</span>
                ) : null}
              </p>
              {c.strengths ? (
                <p className="whitespace-pre-wrap">Points forts : {c.strengths}</p>
              ) : null}
              {c.progress ? <p className="whitespace-pre-wrap">Progrès : {c.progress}</p> : null}
              {c.feedback ? (
                <p className="whitespace-pre-wrap">Commentaire : {c.feedback}</p>
              ) : null}
              {c.personalNote ? (
                <p className="whitespace-pre-wrap">Mot personnel : {c.personalNote}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Observations de séance et d’oral">
        <Observations
          items={basis.observations}
          empty="Aucune observation sur cette personne (hors observations privées)."
        />
      </Block>

      {basis.groups.length === 0 ? (
        <Block title="Groupe">
          <p className="text-muted-foreground">Cette personne n’est dans aucun groupe.</p>
        </Block>
      ) : null}
      {basis.groups.map((g) => (
        <Block key={g.id} title={/^groupe\b/i.test(g.name) ? g.name : `Groupe ${g.name}`}>
          <Observations
            items={g.observations}
            empty="Aucune observation saisie sur ce groupe. Celles écrites sur une personne sont dans le bloc du dessus."
          />
        </Block>
      ))}
    </>
  );
}
