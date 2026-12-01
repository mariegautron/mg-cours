import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, CopyPlus, Pencil } from "lucide-react";

import { duplicateQuestion, setQuestionArchived } from "@/app/(app)/questions/actions";
import { Markdown } from "@/components/markdown";
import { QuestionView } from "@/components/questions/question-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Fold } from "@/components/ui/fold";
import { MainSideLayout } from "@/components/ui/layouts";
import { PageHeader } from "@/components/ui/page-header";
import { getQuestion } from "@/lib/questions/queries";
import { setQuestionResources } from "@/app/(app)/questions/link-actions";
import { LinkPicker } from "@/components/questions/link-picker";
import { listQuestionLinks } from "@/lib/questions/link-queries";
import { listResources } from "@/lib/resources/queries";
import { QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/questions/types";

export async function generateMetadata({
  params,
}: PageProps<"/questions/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: (await getQuestion(id))?.name ?? "Question" };
}

export default async function QuestionPage({ params, searchParams }: PageProps<"/questions/[id]">) {
  const { id } = await params;
  const { error } = await searchParams;
  const [q, links, resources] = await Promise.all([
    getQuestion(id),
    listQuestionLinks(),
    listResources(),
  ]);
  if (!q) notFound();
  const linkedIds = links.pairs.filter((p) => p.questionId === id).map((p) => p.resourceId);
  const linkedResources = resources.filter((r) => linkedIds.includes(r.id));
  const type = q.type as QuestionType;
  const points = Number(q.default_points);

  return (
    <div className="space-y-5">
      <PageHeader
        title={q.name}
        status={
          <span className="flex flex-wrap gap-2">
            <Badge variant="secondary">{QUESTION_TYPE_LABELS[type]}</Badge>
            <Badge variant="outline">{q.category || "Sans catégorie"}</Badge>
            <Badge variant="outline">
              {points} pt{points > 1 ? "s" : ""}
            </Badge>
            {q.tags.map((t) => (
              <Badge key={t} variant="outline">
                {t}
              </Badge>
            ))}
            {q.archived_at ? <Badge variant="outline">Archivée</Badge> : null}
          </span>
        }
        primary={{
          id: "q-edit",
          label: "Modifier",
          href: `/questions/${id}/edit`,
          icon: <Pencil aria-hidden />,
        }}
        more={[
          {
            id: "q-dup",
            element: (
              <form action={duplicateQuestion.bind(null, id)}>
                <Button type="submit" size="sm" variant="secondary">
                  <CopyPlus aria-hidden />
                  Dupliquer
                </Button>
              </form>
            ),
          },
          {
            id: "q-arch",
            element: (
              <form action={setQuestionArchived.bind(null, id, !q.archived_at)}>
                <Button type="submit" size="sm" variant="secondary">
                  {q.archived_at ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                  {q.archived_at ? "Désarchiver" : "Archiver"}
                </Button>
              </form>
            ),
          },
        ]}
      />
      {typeof error === "string" ? (
        <p role="alert" className="text-destructive text-sm">
          La duplication a échoué : {error}.
        </p>
      ) : null}

      <MainSideLayout
        split
        side={
          <section aria-labelledby="origin" className="bg-card space-y-3 rounded-xl border p-4">
            <h2 id="origin" className="text-sm font-semibold">
              Ressource d’origine
            </h2>
            {!links.available ? (
              <p className="text-muted-foreground text-sm">
                La liaison sera disponible après la mise à jour de la base de données.
              </p>
            ) : (
              <>
                {linkedResources.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Cette question n’est liée à aucune ressource.
                  </p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {linkedResources.map((r) => (
                      <li key={r.id}>
                        <Link href={`/resources/${r.id}`} className="underline underline-offset-2">
                          {r.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <details className="rounded-md border p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    Lier à des ressources
                  </summary>
                  <div className="mt-3">
                    <LinkPicker
                      action={setQuestionResources.bind(null, id)}
                      items={resources.map((r) => ({
                        id: r.id,
                        label: r.title,
                        hint: r.category ?? undefined,
                      }))}
                      selected={linkedIds}
                      legend="Ressources"
                      filterLabel="Chercher une ressource à lier"
                    />
                  </div>
                </details>
              </>
            )}
          </section>
        }
      >
        <section aria-labelledby="preview" className="space-y-3">
          <h2 id="preview" className="text-sm font-semibold">
            Aperçu tel que l’étudiant·e le voit
          </h2>
          <QuestionView
            idPrefix="preview"
            label="Question"
            type={type}
            statement={q.statement}
            points={points}
            choices={q.choices.map((c) => ({ id: c.id, text: c.text }))}
          />
        </section>

        {q.general_feedback ? (
          <div>
            <h2 className="mb-1 text-sm font-semibold">Retour général</h2>
            <Markdown source={q.general_feedback} />
          </div>
        ) : null}
        <Fold title="Corrigé" hint="pour toi seule">
          {type === "numerical" ? (
            <p>
              Valeur attendue : <strong>{q.numeric_value}</strong>
              {q.numeric_tolerance ? ` (± ${q.numeric_tolerance})` : ""}
            </p>
          ) : type === "open" ? (
            <p className="text-muted-foreground text-sm">Réponse libre : relue à la main.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {q.choices.map((c) => (
                <li key={c.id}>
                  <span className="font-medium">
                    {Number(c.fraction) > 0
                      ? "Bonne réponse"
                      : Number(c.fraction) < 0
                        ? "Pénalisé"
                        : "Fausse"}
                    {Number(c.fraction) !== 0 && Number(c.fraction) !== 1
                      ? ` (${Math.round(Number(c.fraction) * 100)} %)`
                      : ""}
                    {" : "}
                  </span>
                  {c.text}
                  {c.feedback ? (
                    <span className="text-muted-foreground"> — {c.feedback}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Fold>
      </MainSideLayout>
    </div>
  );
}
