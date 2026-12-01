import { formatNumber } from "@/lib/format";
import { Check, MessageSquareText } from "lucide-react";
import type { FollowUp } from "@/lib/deposits/follow-up";
import { type Espace, type EspaceEvaluation } from "@/lib/modules/espace";
import { lateLabel, parisDayTime } from "@/lib/deposits/rules";
import { type Frise } from "@/lib/modules/frise";
import type { PublicSheet } from "@/lib/result-links/sheet";

/**
 * Tableau de bord du cours (espace étudiant·e, desktop d'abord) : menu à gauche, contenu à droite.
 * Les étudiant·es sont vouvoyé·es. Aucune donnée privée : tout vient de l'instantané publié.
 */
export interface EspaceData {
  token: string;
  /** Préfixe des adresses (`/espace/<jeton>`). */
  base: string;
  firstName: string | null;
  frise: Frise;
  espace: Espace | null;
  results: { sheet: PublicSheet; publishedAt: string | null }[];
  publishedAt: string | null;
  /** Dépôts de cette personne (ou de son groupe), par évaluation : heure serveur et retard en minutes. */
  deposits?: Record<string, { at: string; late: number }>;
  /** Points d'étape non notés : documents enregistrés et retour publié, par évaluation. */
  followUp?: Record<string, FollowUp>;
  /** Excusé·e au QCM principal, rattrapage prévu : pas d'invitation à passer le QCM. */
  quizMakeupPlanned?: boolean;
  /** Appréciation du module, seulement si l'enseignante l'a publiée. */
  appreciation?: string | null;
}

export type EspaceSection = "accueil" | "cours" | "documents" | "projet" | "evaluation" | "notes";

/** « 1 pt », « 1,5 pt », « 3 pts » : virgule française, pluriel à partir de 2. */
export const pts = (n: number) => `${formatNumber(n)} pt${n >= 2 ? "s" : ""}`;

export const card = "bg-card rounded-xl border p-5 shadow-sm";

export const tile =
  "bg-card hover:bg-accent focus-visible:ring-ring block rounded-xl border p-5 shadow-sm focus-visible:ring-2 focus-visible:outline-none";

/** État du rendu en une phrase, au tutoiement : rendu, rendu en retard, à rendre, ou pas encore rendu. */
export function depositStatus(
  e: EspaceEvaluation,
  due: string | null,
  deposit: { at: string; late: number } | undefined,
  today: string,
): string | null {
  if (e.submit.mode !== "app") return null;
  if (e.flexible) return deposit ? `Déposé le ${parisDayTime(deposit.at)}` : null;
  if (deposit) {
    const when = parisDayTime(deposit.at);
    return deposit.late > 0 ? `Rendu en retard (${lateLabel(deposit.late)})` : `Rendu le ${when}`;
  }
  if (due && due < today) {
    return "Pas encore rendu. Tu peux encore déposer, ce sera signalé en retard.";
  }
  return null;
}

export function dateOfEvaluation(e: EspaceEvaluation, frise: Frise) {
  return (
    e.date ??
    (e.sessionNumber
      ? (frise.sessions.find((s) => s.number === e.sessionNumber)?.date ?? null)
      : null)
  );
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="max-w-2xl space-y-2">
      <h1>{title}</h1>
      <p className="text-muted-foreground">{text}</p>
    </div>
  );
}

/** État d'une évaluation : seul ce qui demande à être lu est plein, le reste reste discret. */
export function StatusBadge({ status }: { status: string }) {
  const base = "inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-sm font-semibold";
  if (status === "retour disponible") {
    return (
      <span className={`${base} bg-primary text-primary-foreground`}>
        <MessageSquareText aria-hidden className="size-4" />
        Retour disponible
      </span>
    );
  }
  if (status === "déposé") {
    return (
      <span className={`${base} border-success text-success border`}>
        <Check aria-hidden className="size-4" />
        Déposé
      </span>
    );
  }
  if (status === "dépôt ouvert") {
    return <span className="text-muted-foreground text-sm">Dépôt ouvert</span>;
  }
  return <span className={`${base} bg-muted`}>{status}</span>;
}
