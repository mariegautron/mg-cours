import "server-only";

import { Resend } from "resend";

import { appSender } from "@/lib/brand";
import { serverEnv } from "@/lib/env";

export interface Email {
  to: string;
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer }[];
  /** Expéditeur tel qu'il est configuré, sans « via Marelle » (facture). */
  plainSender?: boolean;
}

export type EmailResult = { ok: true } | { ok: false; reason: string };

/** À vérifier avant de préparer des envois. La cause va dans les journaux, pas à l'écran. */
export function emailEnabled(): boolean {
  const { RESEND_API_KEY, RESEND_FROM } = serverEnv();
  if (RESEND_API_KEY && RESEND_FROM) return true;
  console.error("[e-mail] envoi désactivé : RESEND_API_KEY ou RESEND_FROM manquant");
  return false;
}

/**
 * Envoie un e-mail à une seule personne (les adresses des autres ne sont jamais visibles). Ne lève
 * jamais d'erreur. Les journaux ne contiennent ni l'adresse ni le texte.
 */
export async function sendEmail(email: Email): Promise<EmailResult> {
  const { RESEND_API_KEY, RESEND_FROM } = serverEnv();
  if (!RESEND_API_KEY || !RESEND_FROM)
    return { ok: false, reason: "l’envoi d’e-mails n’est pas encore activé" };
  try {
    const { error } = await new Resend(RESEND_API_KEY).emails.send({
      from: email.plainSender ? RESEND_FROM : appSender(RESEND_FROM),
      to: [email.to],
      subject: email.subject,
      text: email.text,
      ...(email.attachments ? { attachments: email.attachments } : {}),
    });
    if (!error) return { ok: true };
    console.error("[e-mail] échec de l’envoi", error.name);
    return { ok: false, reason: error.message };
  } catch (error) {
    console.error("[e-mail] échec de l’envoi", error instanceof Error ? error.name : "inconnu");
    return { ok: false, reason: error instanceof Error ? error.message : "Envoi impossible." };
  }
}
