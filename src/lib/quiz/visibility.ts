/**
 * Le corrigé n'est visible qu'une fois le QCM fermé POUR TOUT LE MONDE, rattrapages compris (sinon il
 * fuiterait vers les absent·es excusé·es). Miroir en TypeScript de `mg_quiz_family_closed` (SQL), pour
 * dire à Marie pourquoi le corrigé n'est pas encore visible.
 */
export function familyClosedReason(input: {
  /** Statuts du QCM d'origine et de ses rattrapages. */
  statuses: readonly ("draft" | "published" | "closed")[];
  /** Absent·es excusé·es de l'évaluation d'origine. */
  excusedCount: number;
  /** Un QCM de rattrapage existe. */
  hasMakeupQuiz: boolean;
}): string | null {
  const open = input.statuses.filter((s) => s !== "closed").length;
  if (open > 0)
    return `${open} QCM (rattrapages compris) ${open > 1 ? "ne sont pas encore clôturés" : "n’est pas encore clôturé"} : le corrigé reste caché pour que rien ne fuite vers celles et ceux qui passent plus tard.`;
  if (input.excusedCount > 0 && !input.hasMakeupQuiz)
    return `${input.excusedCount} absent·e${input.excusedCount > 1 ? "s" : ""} excusé·e${input.excusedCount > 1 ? "s" : ""} n’ont pas encore de rattrapage : le corrigé reste caché.`;
  return null;
}

/** Ce que les étudiant·es verront après la clôture (réglage « Ce que voient les étudiant·es »). */
export function afterCloseText(
  mode: "never" | "after_submit" | "after_close",
  /** Raison pour laquelle le corrigé restera caché même après cette clôture, sinon `null`. */
  stillHidden: string | null,
): string {
  if (mode === "never")
    return "Les étudiant·es ne verront ni leur note ni le corrigé (c’est ton réglage).";
  if (stillHidden) return `Le corrigé restera caché pour l’instant. ${stillHidden}`;
  return mode === "after_submit"
    ? "Les étudiant·es voient déjà leur note corrigée et verront aussi le corrigé."
    : "Les étudiant·es verront leur note et le corrigé.";
}
