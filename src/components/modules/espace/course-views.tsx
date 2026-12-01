import Link from "next/link";
import { Markdown, markdownOutline } from "@/components/markdown";
import { documentKind } from "@/lib/modules/espace";
import { formatSize } from "@/lib/storage/files";
import { dueLabel, flatFiches } from "@/lib/modules/espace";
import { sessionHeading } from "@/lib/modules/frise";
import { Empty, type EspaceData, tile } from "@/components/modules/espace/shared";

export function CoursListView({ data }: { data: EspaceData }) {
  const courses = data.espace?.courses ?? [];
  if (!courses.length)
    return <Empty title="Cours" text="Aucune fiche n’est publiée pour l’instant." />;
  return (
    <div className="max-w-4xl">
      <h1 className="mb-6">Cours</h1>
      <div className="space-y-8">
        {courses.map((c) => {
          const date = data.frise.sessions.find((x) => x.number === c.number)?.date ?? null;
          return (
            <section key={c.number} aria-labelledby={`seance-${c.number}`}>
              <h2 id={`seance-${c.number}`} className="mb-2 text-sm font-semibold">
                {sessionHeading(c)}
                {date ? (
                  <span className="text-muted-foreground ml-2 text-sm font-normal">
                    · {dueLabel(date, null)}
                  </span>
                ) : null}
              </h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {c.resources.map((r, i) => (
                  <li key={i}>
                    <Link href={`${data.base}/cours/${c.number}/${i + 1}`} className={tile}>
                      <strong>{r.title}</strong>
                      <span className="text-muted-foreground block text-sm">{r.kindLabel}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** Sommaire : les parties, et sous chacune ses diapos repliées. */
function FicheToc({ toc }: { toc: ReturnType<typeof markdownOutline> }) {
  const groups: { head: (typeof toc)[number]; children: typeof toc }[] = [];
  for (const h of toc) {
    if (h.level === 1 || groups.length === 0) groups.push({ head: h, children: [] });
    else groups[groups.length - 1].children.push(h);
  }
  const link =
    "focus-visible:ring-ring inline-block min-h-6 rounded hover:underline focus-visible:ring-2 focus-visible:outline-none";
  return (
    <ul className="mt-2 space-y-2 text-sm">
      {groups.map(({ head, children }) => (
        <li key={head.id}>
          <a href={`#${head.id}`} className={`${link} font-semibold`}>
            {head.text}
          </a>
          {children.length > 0 ? (
            <details>
              <summary className="text-muted-foreground min-h-6 cursor-pointer text-xs">
                {children.length} point{children.length > 1 ? "s" : ""}
                <span className="sr-only"> : {head.text}</span>
              </summary>
              <ul className="mt-1 space-y-1 border-l pl-3">
                {children.map((c) => (
                  <li key={c.id}>
                    <a href={`#${c.id}`} className={link}>
                      {c.text}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Une seule fiche à la fois : sommaire des titres, puis « Précédente / Suivante » entre les fiches. */
export function CoursFicheView({
  data,
  session,
  index,
}: {
  data: EspaceData;
  session: number;
  /** Rang de la fiche dans la séance, à partir de 1. */
  index: number;
}) {
  const course = data.espace?.courses.find((c) => c.number === session);
  const resource = course?.resources[index - 1];
  if (!course || !resource) return <Empty title="Cours" text="Cette fiche n’existe pas." />;

  const flat = flatFiches(data.espace);
  const at = flat.findIndex((f) => f.session === session && f.index === index);
  const prev = at > 0 ? flat[at - 1] : null;
  const next = at >= 0 && at < flat.length - 1 ? flat[at + 1] : null;
  const href = (f: { session: number; index: number }) =>
    `${data.base}/cours/${f.session}/${f.index}`;
  const toc = resource.content ? markdownOutline(resource.content, "fiche") : [];

  /** Une image de la fiche passe par la route protégée du lien, jamais par le bucket. */
  const resolveImage = (src: string) => {
    if (/^(https?:|data:image\/)/i.test(src)) return src;
    const last = src.split(/[?#]/)[0].split("/").pop() ?? "";
    let name = last;
    try {
      name = decodeURIComponent(last);
    } catch {
      /* nom mal encodé : gardé tel quel */
    }
    return `${data.base}/fichier/${session}/${index - 1}/${encodeURIComponent(name)}`;
  };

  return (
    <div className="flex flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_15rem] xl:gap-10">
      <article aria-labelledby="fiche-titre" className="max-w-3xl min-w-0">
        <p className="mb-2 text-sm">
          <Link href={`${data.base}/cours`} className="underline underline-offset-2">
            ← Tous les cours
          </Link>
          <span className="text-muted-foreground"> · {sessionHeading(course)}</span>
        </p>
        <h1 id="fiche-titre">{resource.title}</h1>
        <p className="text-muted-foreground mt-1 mb-6 text-sm">
          {[resource.kindLabel, `Fiche ${at + 1} sur ${flat.length}`].filter(Boolean).join(" · ")}
        </p>
        {resource.content ? (
          <Markdown
            source={resource.content}
            headingLevel={2}
            anchorPrefix="fiche"
            resolveImageSrc={resolveImage}
            variant="fiche"
            imageNames={resource.images.map((i) => i.name)}
          />
        ) : null}
        {resource.url ? (
          <p className="mt-3">
            <a
              href={resource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
            >
              Ouvrir le lien<span className="sr-only"> (nouvel onglet)</span>
            </a>
          </p>
        ) : null}
        {resource.documents.length > 0 ? (
          <section aria-labelledby="fiche-documents" className="mt-8">
            <h2 id="fiche-documents" className="text-sm font-semibold">
              Documents à télécharger
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {resource.documents.map((d) => (
                <li key={d.name}>
                  <a
                    href={`${data.base}/document/${session}/${index - 1}/${encodeURIComponent(d.name)}`}
                    className="underline underline-offset-2"
                  >
                    Télécharger {d.name.replace(/\.[^.]+$/, "")} ({documentKind(d.name)},{" "}
                    {formatSize(d.size)})
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <nav
          aria-label="Fiches voisines"
          className="mt-10 flex flex-wrap justify-between gap-3 border-t pt-5"
        >
          {prev ? (
            <Link href={href(prev)} className={`${tile} flex-1 basis-60`}>
              <span className="text-muted-foreground block text-xs">← Précédente</span>
              <strong>{prev.title}</strong>
            </Link>
          ) : (
            <span className="flex-1 basis-60" />
          )}
          {next ? (
            <Link href={href(next)} className={`${tile} flex-1 basis-60 text-right`}>
              <span className="text-muted-foreground block text-xs">Suivante →</span>
              <strong>{next.title}</strong>
            </Link>
          ) : null}
        </nav>
      </article>
      {toc.length > 1 ? (
        <>
          <nav aria-label="Sommaire de la fiche" className="order-first mb-4 xl:hidden">
            <details className="bg-card rounded-xl border p-3">
              <summary className="min-h-6 cursor-pointer text-sm font-bold">
                Dans cette fiche
              </summary>
              <FicheToc toc={toc} />
            </details>
          </nav>
          <nav aria-label="Sommaire de la fiche" className="hidden xl:block">
            <div className="xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto">
              <p className="mb-2 text-sm font-bold">Dans cette fiche</p>
              <FicheToc toc={toc} />
            </div>
          </nav>
        </>
      ) : null}
    </div>
  );
}
