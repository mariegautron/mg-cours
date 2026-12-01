import { frDate } from "@/lib/fr-time";
import { PageHeader } from "@/components/ui/page-header";
import { MainSideLayout } from "@/components/ui/layouts";
import { Fold } from "@/components/ui/fold";
import { schoolYearOf } from "@/lib/modules/list-state";
import { EmptyState } from "@/components/empty-state";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "lucide-react";

import { addResourceToSession } from "@/app/(app)/resources/actions";
import { AddToSession } from "@/components/resources/add-to-session";
import { Markdown, markdownOutline } from "@/components/markdown";
import { AudienceBadge, KindBadge, StatusBadge } from "@/components/resources/resource-badges";
import { resourceSlides } from "@/components/present/deck";
import { ResourceActions } from "@/components/resources/resource-actions";
import { ResourceFiles } from "@/components/resources/resource-files";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { parseResourceFiles, resolveImageSrc } from "@/lib/resources/files";
import { AUDIENCE_LABELS } from "@/lib/resources/kind";
import { getResource, getResourceUsage } from "@/lib/resources/queries";
import { setResourceQuestions } from "@/app/(app)/questions/link-actions";
import { LinkPicker } from "@/components/questions/link-picker";
import { listQuestionLinks } from "@/lib/questions/link-queries";
import { linkedQuestionsTitle } from "@/lib/questions/links";
import { listQuestions } from "@/lib/questions/queries";
import { OpenInWindowButton } from "@/components/present/open-in-window-button";
import { DuplicateResource } from "@/components/resources/duplicate-resource";
import { listActiveModules } from "@/lib/modules/queries";
import { originQuery, readCourseOrigin } from "@/lib/resources/course-origin";

export async function generateMetadata({
  params,
}: PageProps<"/resources/[id]">): Promise<Metadata> {
  const { id } = await params;
  const resource = await getResource(id);
  return { title: resource?.title ?? "Ressource" };
}

export default async function ResourcePage({ params, searchParams }: PageProps<"/resources/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const [resource, modules, links, bank, origin, activeModules] = await Promise.all([
    getResource(id),
    getResourceUsage(id),
    listQuestionLinks(),
    listQuestions(),
    readCourseOrigin(sp),
    listActiveModules(),
  ]);
  const questionAdded = sp.question === "ajoutee";
  const fromCourse = origin ? `?${originQuery(origin.moduleId, origin.courseId)}` : "";
  if (!resource) notFound();
  const files = parseResourceFiles(resource.files);
  const outline = resource.content ? markdownOutline(resource.content, "c") : [];
  const teacherOnly = resource.audience === "teacher";
  const linkedIds = links.pairs.filter((p) => p.resourceId === id).map((p) => p.questionId);
  const linkedQuestions = bank.filter((q) => linkedIds.includes(q.id));

  const slideCount = teacherOnly ? 0 : resourceSlides(0, resource).length;
  const card = "bg-card rounded-xl border p-5";
  const tab =
    "focus-visible:ring-ring inline-flex min-h-11 items-center border-b-[3px] border-transparent text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:outline-none";
  const modifiedOn = frDate(resource.updated_at, {
    day: "2-digit",
    month: "2-digit",
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title={resource.title}
        status={resource.archived_at ? <Badge variant="outline">Archivée</Badge> : null}
        primary={
          resource.archived_at
            ? null
            : { id: "ri-add", label: "Ajouter à une séance", href: "#ajouter-seance" }
        }
        secondary={[
          teacherOnly
            ? null
            : {
                id: "ri-present",
                element: (
                  <OpenInWindowButton
                    href={`/present/resources/${resource.id}${resource.status === "ready" ? "" : "?apercu=1"}`}
                    variant="secondary"
                  >
                    {resource.status === "ready" ? "Présenter" : "Aperçu (pas encore projetable)"}
                  </OpenInWindowButton>
                ),
              },
          {
            id: "ri-edit",
            label: resource.content ? "Modifier" : "Écrire le contenu",
            href: `/resources/${resource.id}/edit${fromCourse}`,
          },
        ]}
        more={[
          origin ? { id: "ri-back", label: `Revenir à ${origin.label}`, href: origin.href } : null,
          {
            id: "ri-hist",
            label: "Historique",
            href: `/resources/${resource.id}/history`,
            icon: <History aria-hidden />,
          },
          {
            id: "ri-dup",
            element: (
              <DuplicateResource
                resourceId={resource.id}
                modules={activeModules}
                origin={origin}
                open={sp.dupliquer === "1"}
              />
            ),
          },
          {
            id: "ri-del",
            danger: true,
            element: <ResourceActions id={resource.id} archived={!!resource.archived_at} />,
          },
        ]}
      />
      <MainSideLayout
        side={
          <>
            <div id="ajouter-seance" className="scroll-mt-4">
              {resource.archived_at ? null : (
                <AddToSession
                  resourceId={resource.id}
                  action={addResourceToSession.bind(null, resource.id)}
                />
              )}
            </div>

            <section aria-labelledby="usage" className={card}>
              <h2 id="usage" className="mb-2 text-sm font-semibold">
                Où elle sert
              </h2>
              {modules.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Retenue pour aucun module, dans aucune séance.
                </p>
              ) : (
                <ul className="divide-y text-sm">
                  {modules.map((m) => (
                    <li key={m.id} className="py-2">
                      <p className="flex flex-wrap justify-between gap-2">
                        <Link href={`/modules/${m.id}`} className="underline underline-offset-2">
                          {m.name}
                        </Link>
                        <span className="text-muted-foreground">
                          {schoolYearOf(m.year)}
                          {m.archived ? " · archivé" : ""}
                        </span>
                      </p>
                      {m.sessions.length === 0 ? (
                        <p className="text-muted-foreground text-xs">
                          retenue, pas encore dans une séance
                        </p>
                      ) : (
                        <ul className="text-muted-foreground mt-0.5 text-xs">
                          {m.sessions.map((c) => (
                            <li key={c.courseId}>
                              au déroulé :{" "}
                              <Link
                                href={`/modules/${m.id}/courses/${c.courseId}`}
                                className="underline underline-offset-2"
                              >
                                {c.label}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="visibility" className={card}>
              <h2 id="visibility" className="mb-1 text-sm font-semibold">
                Classement
              </h2>
              <p className="text-muted-foreground text-sm">
                {AUDIENCE_LABELS[resource.audience]}
                {teacherOnly
                  ? " : jamais projetée ni incluse dans l’export PDF des cours."
                  : " : projetable et incluse dans l’export PDF des cours."}
              </p>
              {resource.tags.length ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {resource.tags.map((t) => (
                    <Badge key={t} variant="outline">
                      {t}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </section>

            <section aria-labelledby="files" className={card}>
              <h2 id="files" className="mb-2 text-sm font-semibold">
                Fichiers
                {files.length ? ` (${files.length})` : ""}
              </h2>
              <ResourceFiles resourceId={resource.id} files={files} />
            </section>
            {outline.length > 1 ? (
              <Fold title="Sommaire" hint={`${outline.length} titres`}>
                <ol className="space-y-1 text-sm">
                  {outline.map((h) => (
                    <li key={h.id} className={h.level === 2 ? "pl-3" : undefined}>
                      <a
                        href={`#${h.id}`}
                        className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </Fold>
            ) : null}
          </>
        }
      >
        <section aria-label="Ressource" className={`${card} space-y-4`}>
          <div className="flex flex-wrap gap-1.5">
            <KindBadge kind={resource.kind} />
            <AudienceBadge audience={resource.audience} />
            <StatusBadge status={resource.status} />
            {resource.status === "ready" ? <Badge variant="secondary">Prête</Badge> : null}
            {resource.audience === "students" ? <Badge variant="outline">Étudiant·es</Badge> : null}
            {resource.category ? <Badge variant="secondary">{resource.category}</Badge> : null}
          </div>
          {resource.intent_note ? (
            resource.status === "ready" ? (
              <p className="text-muted-foreground max-w-prose text-sm">
                Note : {resource.intent_note}
              </p>
            ) : (
              <p className="max-w-prose text-sm">
                <strong>À construire :</strong> {resource.intent_note}
              </p>
            )
          ) : null}
          {resource.description ? (
            <p className="text-muted-foreground max-w-prose">{resource.description}</p>
          ) : null}

          <nav aria-label="Vues de la ressource" className="border-b">
            <ul className="flex flex-wrap gap-x-6">
              <li>
                <span aria-current="page" className={`${tab} border-primary text-foreground`}>
                  Lire
                </span>
              </li>
              {teacherOnly ? null : (
                <li>
                  <Link href={`/present/resources/${resource.id}`} className={tab}>
                    Diapositives · {slideCount}
                  </Link>
                </li>
              )}
              <li>
                <a href="#linked-questions" className={tab}>
                  Questions · {linkedQuestions.length}
                </a>
              </li>
            </ul>
          </nav>

          {resource.url ? (
            <p className="text-sm">
              Lien :{" "}
              <a
                href={resource.url}
                target="_blank"
                rel="noreferrer"
                className="break-all underline underline-offset-2"
              >
                {resource.url}
              </a>
            </p>
          ) : null}

          {resource.content ? (
            <section aria-labelledby="content" className="bg-muted/40 max-w-prose rounded-xl p-4">
              <h2 id="content" className="sr-only text-sm font-semibold">
                Contenu
              </h2>
              <Markdown
                variant="fiche"
                source={resource.content}
                showNotes
                anchorPrefix="c"
                resolveImageSrc={(src) => resolveImageSrc(resource.id, src)}
              />
            </section>
          ) : (
            <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
              Pas de contenu rédigé.{" "}
              <Link
                href={`/resources/${resource.id}/edit`}
                className="underline underline-offset-2"
              >
                Écrire le contenu
              </Link>
            </p>
          )}
          <p className="text-muted-foreground text-sm">
            Dernière modification le {modifiedOn}.
            {slideCount > 0
              ? ` Les diapos sont découpées automatiquement : ${slideCount} diapositive${slideCount > 1 ? "s" : ""}.`
              : ""}
          </p>

          <section aria-labelledby="linked-questions" className="space-y-3 border-t pt-4">
            <h2 id="linked-questions" className="text-sm font-semibold">
              {linkedQuestionsTitle(linkedQuestions.length)}
            </h2>
            {!links.available ? (
              <p className="text-muted-foreground text-sm">
                Les questions liées seront disponibles après la mise à jour de la base de données.
              </p>
            ) : (
              <>
                {linkedQuestions.length === 0 ? (
                  <EmptyState
                    compact
                    title="Cette ressource n’a pas de question"
                    description="Ajoutes-en pour lancer un quiz ou générer un QCM."
                    actions={[
                      { label: "Ajouter une question", href: `/questions/new?resource=${id}` },
                    ]}
                  />
                ) : (
                  <ul className="space-y-1 text-sm">
                    {linkedQuestions.map((q) => (
                      <li key={q.id}>
                        <Link href={`/questions/${q.id}`} className="underline underline-offset-2">
                          {q.name}
                        </Link>
                        <span className="text-muted-foreground"> — {q.statement.slice(0, 90)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {questionAdded ? (
                  <p role="status" className="text-mint text-sm font-semibold">
                    Question ajoutée.
                  </p>
                ) : null}
                {linkedQuestions.length > 0 ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/questions/new?resource=${id}`}>Ajouter une question</Link>
                  </Button>
                ) : null}
                {bank.length ? (
                  <details className="rounded-md border p-3">
                    <summary className="cursor-pointer text-sm font-medium">
                      Lier des questions
                    </summary>
                    <div className="mt-3">
                      <LinkPicker
                        action={setResourceQuestions.bind(null, id)}
                        items={bank
                          .filter((q) => !q.archived_at)
                          .map((q) => ({ id: q.id, label: q.name, hint: q.category || undefined }))}
                        selected={linkedIds}
                        legend="Questions de la banque"
                        filterLabel="Chercher une question"
                      />
                    </div>
                  </details>
                ) : null}
              </>
            )}
          </section>
        </section>
      </MainSideLayout>
    </div>
  );
}
