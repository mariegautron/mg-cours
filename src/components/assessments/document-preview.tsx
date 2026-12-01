"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { itemTitle, type SubmissionItemLike } from "@/lib/projects/submission-items";

export type PreviewKind = "pdf" | "image" | "word" | "text" | "link" | "other";

/** Façon d'afficher un élément rendu, d'après son type. Le reste s'ouvre à part. */
export function previewKind(i: SubmissionItemLike): PreviewKind {
  if (i.kind === "link") return "link";
  const name = i.file_name ?? "";
  if (/\.pdf$/i.test(name)) return "pdf";
  if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return "image";
  if (/\.docx$/i.test(name)) return "word";
  if (/\.(txt|md)$/i.test(name)) return "text";
  return "other";
}

/** Adresse d'ouverture à part : le lien, l'aperçu (PDF, image), sinon le téléchargement. */
export function openHref(assessmentId: string, i: SubmissionItemLike): string {
  const kind = previewKind(i);
  if (kind === "link") return i.url ?? "";
  const href = `/api/assessments/${assessmentId}/submissions/${i.id}`;
  return kind === "pdf" || kind === "image" ? `${href}?apercu=1` : href;
}

const PAPER = "min-h-96 w-full flex-1 bg-[#f3f3f5]";

/**
 * Page autonome pour un document converti : affichée dans un cadre isolé (`sandbox` sans script),
 * où rien ne peut être chargé de l'extérieur. Un fichier rendu ne peut donc rien exécuter ici.
 */
const paperPage = (body: string) => `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<base target="_blank"><style>
body{margin:0 auto;max-width:46rem;padding:2rem;background:#f3f3f5;color:#1b1b22;font:1rem/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
img{max-width:100%;height:auto}table{border-collapse:collapse}td,th{border:1px solid #8a8a96;padding:.25rem .5rem;vertical-align:top}
h1,h2,h3{line-height:1.25}a{color:#3b2bb0}
</style></head><body>${body}</body></html>`;

/** Word (converti dans le navigateur, sans service extérieur) ou texte brut. */
function ConvertedFile({
  href,
  kind,
  title,
}: {
  href: string;
  kind: "word" | "text";
  title: string;
}) {
  const [result, setResult] = useState<
    { status: "loading" } | { status: "error" } | { status: "ready"; content: string }
  >({ status: "loading" });

  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        const res = await fetch(href, { signal: abort.signal });
        if (!res.ok) throw new Error(`Fichier illisible (${res.status})`);
        let content: string;
        if (kind === "text") content = await res.text();
        else {
          const { default: mammoth } = await import("mammoth");
          content = (await mammoth.convertToHtml({ arrayBuffer: await res.arrayBuffer() })).value;
        }
        if (!abort.signal.aborted) setResult({ status: "ready", content });
      } catch (error) {
        if (abort.signal.aborted) return;
        console.error("Aperçu du rendu", error);
        setResult({ status: "error" });
      }
    })();
    return () => abort.abort();
  }, [href, kind]);

  if (result.status !== "ready")
    return (
      <p role="status" className="text-muted-foreground m-auto p-6 text-sm">
        {result.status === "loading"
          ? "Ouverture du document…"
          : "Ce document ne peut pas être affiché ici. Utilise « Ouvrir à part »."}
      </p>
    );
  if (kind === "text")
    return (
      <pre
        className={`${PAPER} overflow-auto p-8 font-sans text-sm whitespace-pre-wrap text-[#1b1b22]`}
      >
        {result.content}
      </pre>
    );
  return (
    <iframe
      title={`Aperçu : ${title}`}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={paperPage(result.content)}
      className={PAPER}
    />
  );
}

const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`
    : `${Math.max(1, Math.round(bytes / 1024))} Ko`;

/** Un élément rendu, affiché dans la page quand c'est possible, sinon en grande carte. */
export function DocumentPreview({
  assessmentId,
  item,
}: {
  assessmentId: string;
  item: SubmissionItemLike;
}) {
  const kind = previewKind(item);
  const href = openHref(assessmentId, item);
  const title = itemTitle(item);

  if (kind === "pdf")
    return <iframe title={`Aperçu : ${title}`} src={href} className="min-h-96 w-full flex-1" />;
  if (kind === "image")
    return (
      // eslint-disable-next-line @next/next/no-img-element -- fichier privé servi par l'API, taille inconnue
      <img
        src={href}
        alt={`Rendu : ${title}`}
        loading="lazy"
        decoding="async"
        className="m-auto max-w-full"
      />
    );
  if (kind === "word" || kind === "text")
    return <ConvertedFile key={item.id} href={href} kind={kind} title={title} />;

  const Icon = kind === "link" ? Link2 : FileText;
  const size = (item as { size_bytes?: number | null }).size_bytes;
  return (
    <div className="m-auto flex max-w-full flex-col items-center gap-3 p-8 text-center">
      <Icon aria-hidden className="text-muted-foreground size-10" />
      <p className="max-w-full font-semibold break-words">{title}</p>
      <p className="text-muted-foreground max-w-full text-sm break-all">
        {kind === "link"
          ? (item.url ?? "").replace(/^https?:\/\//, "")
          : `Pas d’aperçu pour ce format${size ? ` · ${fileSize(size)}` : ""}`}
      </p>
      {href ? (
        <Button asChild data-action="co-open">
          <a href={href} target="_blank" rel="noopener noreferrer">
            {kind === "link" ? <ExternalLink aria-hidden /> : <Download aria-hidden />}
            {kind === "link" ? "Ouvrir" : "Ouvrir à part"}
            <span className="sr-only"> (nouvel onglet)</span>
          </a>
        </Button>
      ) : null}
    </div>
  );
}
