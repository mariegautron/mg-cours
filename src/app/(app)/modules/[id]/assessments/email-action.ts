"use server";

import { emailEnabled, sendEmail } from "@/lib/email/send";
import { logFailure } from "@/lib/supabase/result";
import { renderToBuffer } from "@react-pdf/renderer";
import { revalidatePath } from "next/cache";

import { resultsEmailSubject, resultsEmailText } from "@/lib/assessments/results-email";
import { loadResultSheets } from "@/lib/assessments/results-data";
import { EMAIL_NOT_ENABLED } from "@/lib/messages";
import { ResultsDocument } from "@/lib/pdf/results";
import { createClient } from "@/lib/supabase/server";

/** Mémorise la date d'envoi (rappel « déjà envoyés le … » avant un nouvel envoi). */
async function recordSent(moduleId: string, assessmentId: string) {
  const supabase = await createClient();
  logFailure(
    "Date d'envoi des résultats",
    await supabase
      .from("assessment")
      .update({ results_sent_at: new Date().toISOString() })
      .eq("id", assessmentId),
  );
  revalidatePath(`/modules/${moduleId}/assessments/${assessmentId}`);
}

export interface EmailState {
  error?: string;
  sent?: number;
  skipped?: string[];
}

/** Envoie à chaque étudiant·e sa fiche de résultat en PDF (celles sans e-mail sont listées). */
export async function sendResultsEmail(
  moduleId: string,
  assessmentId: string,
): Promise<EmailState> {
  if (!emailEnabled()) return { error: EMAIL_NOT_ENABLED };

  const sheets = await loadResultSheets(moduleId, assessmentId);
  if (!sheets || sheets.length === 0)
    return { error: "Aucune note n’est saisie : il n’y a rien à envoyer." };

  let sent = 0;
  const skipped: string[] = [];

  for (const sheet of sheets) {
    const withEmail = sheet.recipients.filter((r) => !!r.email);
    for (const r of sheet.recipients) if (!r.email) skipped.push(r.name);
    if (withEmail.length === 0) continue;

    const pdf = Buffer.from(await renderToBuffer(ResultsDocument({ sheets: [sheet] })));
    // Un message par personne : dans un groupe, les adresses des autres membres ne sont jamais visibles.
    for (const r of withEmail) {
      const res = await sendEmail({
        to: r.email as string,
        subject: resultsEmailSubject(sheet),
        text: resultsEmailText(sheet, r.firstName),
        attachments: [{ filename: "resultats.pdf", content: pdf }],
      });
      if (!res.ok) {
        if (sent > 0) await recordSent(moduleId, assessmentId);
        return {
          error: `On n’a pas pu envoyer l’e-mail à ${r.name}. ${sent} e-mail${sent > 1 ? "s" : ""} déjà parti${sent > 1 ? "s" : ""} : ne relance pas tout l’envoi sans vérifier.`,
          sent,
          skipped,
        };
      }
      sent += 1;
    }
  }

  if (sent > 0) await recordSent(moduleId, assessmentId);
  return { sent, skipped };
}
