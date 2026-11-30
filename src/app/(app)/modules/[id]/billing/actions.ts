"use server";

import { revalidatePath } from "next/cache";
import { Resend } from "resend";

import { serverEnv } from "@/lib/env";
import { buildFacturX } from "@/lib/invoice/facturx";
import { getInvoiceByModule, listInvoiceNumbers, loadInvoiceContext } from "@/lib/invoice/queries";
import {
  datesAfterToggle,
  stateAfterToggle,
  validDate,
  type InvoiceBox,
} from "@/lib/invoice/simple";
import { advanceModule } from "@/lib/modules/advance";
import { EMAIL_NOT_ENABLED, failure, NOT_FOUND } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";
import {
  buildInvoiceSnapshot,
  invoiceBlockers,
  missingInvoiceData,
  nextInvoiceNumber,
  type InvoiceSnapshot,
} from "@/lib/ynov/invoice";

export interface BillingActionState {
  error?: string;
  reasons?: string[];
  ok?: boolean;
}

function refresh(moduleId: string) {
  revalidatePath(`/modules/${moduleId}/billing`);
  revalidatePath(`/modules/${moduleId}`);
  revalidatePath("/billing");
  revalidatePath("/dashboard");
}

/**
 * Émet la facture. Toutes les conditions sont revérifiées côté serveur (l'UI n'est
 * qu'un confort) : blocages de processus + mentions obligatoires + XML Factur-X valide.
 */
export async function generateInvoice(moduleId: string): Promise<BillingActionState> {
  const ctx = await loadInvoiceContext(moduleId);
  if (!ctx) return { error: NOT_FOUND.module };

  if (await getInvoiceByModule(moduleId))
    return { error: "Une facture existe déjà pour ce module." };

  const reasons = [...invoiceBlockers(ctx), ...missingInvoiceData(ctx)];
  if (reasons.length > 0) {
    return { error: "On n’a pas pu créer la facture : il reste des points à traiter.", reasons };
  }

  const supabase = await createClient();
  const issuedOn = new Date().toISOString().slice(0, 10);
  const year = Number(issuedOn.slice(0, 4));

  // Numérotation séquentielle : en cas de course (contrainte unique), on relit et on retente.
  for (let attempt = 0; attempt < 3; attempt++) {
    const number = nextInvoiceNumber(year, await listInvoiceNumbers());
    const snapshot: InvoiceSnapshot = buildInvoiceSnapshot(ctx, { number, issuedOn });

    try {
      await buildFacturX(snapshot); // valide XSD + Schematron avant d'enregistrer quoi que ce soit
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Facture Factur-X invalide." };
    }

    const { error } = await supabase.from("invoice").insert({
      module_id: moduleId,
      number,
      status: "ready",
      issued_on: issuedOn,
      due_on: snapshot.dueOn,
      purchase_order_ref: snapshot.purchaseOrderRef,
      hours: snapshot.line.hours,
      unit_price_ex_vat: snapshot.line.unitPriceExVat,
      amount_ex_vat: snapshot.amounts.amountExVat,
      vat_rate: snapshot.amounts.vatRate,
      vat_amount: snapshot.amounts.vatAmount,
      amount_inc_vat: snapshot.amounts.amountIncVat,
      recipient_email: snapshot.buyer.billingEmail,
      snapshot: JSON.parse(JSON.stringify(snapshot)),
    });

    if (!error) {
      await advanceModule(moduleId, "invoice_ready");
      refresh(moduleId);
      return { ok: true };
    }
    if (error.code !== "23505") {
      console.error("[facture] enregistrement impossible", error);
      return { error: failure("enregistrer la facture") };
    }
    if (error.message.includes("invoice_module_uidx")) {
      return { error: "Une facture existe déjà pour ce module." };
    }
  }
  return { error: failure("numéroter la facture") };
}

/** Envoie la facture Factur-X à l'e-mail de facturation de l'école (un seul fichier joint). */
export async function sendInvoiceByEmail(moduleId: string): Promise<BillingActionState> {
  const { RESEND_API_KEY, RESEND_FROM } = serverEnv();
  if (!RESEND_API_KEY || !RESEND_FROM) {
    // La cause technique va dans les journaux du serveur, pas dans l'interface.
    console.error("[e-mail] envoi désactivé : RESEND_API_KEY ou RESEND_FROM manquant");
    return { error: EMAIL_NOT_ENABLED };
  }

  const invoice = await getInvoiceByModule(moduleId);
  if (!invoice?.snapshot) return { error: NOT_FOUND.invoice };
  if (invoice.status === "sent" || invoice.status === "paid") {
    return { error: "Cette facture a déjà été envoyée." };
  }

  const snapshot = invoice.snapshot as unknown as InvoiceSnapshot;
  const { pdf } = await buildFacturX(snapshot);

  const resend = new Resend(RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: RESEND_FROM,
    to: [snapshot.buyer.billingEmail],
    subject: `FACTURE – ${snapshot.seller.name} – ${snapshot.number}`,
    text: `Bonjour,\n\nVeuillez trouver ci-joint la facture ${snapshot.number} (${snapshot.line.designation}).\n\nBien cordialement,\n${snapshot.seller.name}`,
    attachments: [{ filename: `facture-${snapshot.number}.pdf`, content: Buffer.from(pdf) }],
  });
  if (error) {
    console.error("[e-mail] échec de l’envoi de la facture", error);
    return {
      error:
        "On n’a pas pu envoyer l’e-mail : la facture n’est pas marquée comme envoyée. Réessaie dans un instant, ou télécharge le PDF et envoie-le toi-même.",
    };
  }

  return markSent(moduleId, invoice.id);
}

async function markSent(moduleId: string, invoiceId: string): Promise<BillingActionState> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("invoice")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", invoiceId);
  if (error) return { error: failure("enregistrer la facture comme envoyée", { cause: error }) };
  await advanceModule(moduleId, "invoice_sent");
  refresh(moduleId);
  return { ok: true };
}

/** Marque envoyée sans e-mail (dépôt manuel sur la Plateforme Agréée). */
export async function markInvoiceSent(moduleId: string): Promise<BillingActionState> {
  const invoice = await getInvoiceByModule(moduleId);
  if (!invoice) return { error: NOT_FOUND.invoice };
  if (invoice.status !== "ready") return { error: "Cette facture a déjà été envoyée." };
  return markSent(moduleId, invoice.id);
}

export async function markInvoicePaid(moduleId: string): Promise<BillingActionState> {
  const invoice = await getInvoiceByModule(moduleId);
  if (!invoice) return { error: NOT_FOUND.invoice };
  if (invoice.status !== "sent") return { error: "La facture doit d’abord être envoyée." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("invoice")
    .update({ status: "paid", paid_on: new Date().toISOString().slice(0, 10) })
    .eq("id", invoice.id);
  if (error) return { error: failure("enregistrer la facture comme payée", { cause: error }) };
  await advanceModule(moduleId, "paid");
  refresh(moduleId);
  return { ok: true };
}

/**
 * Facture faite hors de l'application : le PDF a été déposé sur le module, on passe le module
 * à l'état final « payée » (plus d'alerte ni de ligne « à facturer »).
 */
export async function markExternalInvoicePaid(moduleId: string): Promise<BillingActionState> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("module_document")
    .select("id", { count: "exact", head: true })
    .eq("module_id", moduleId)
    .eq("kind", "external_invoice");
  if (!count) return { error: "Dépose d’abord le PDF de la facture." };

  await advanceModule(moduleId, "paid");
  refresh(moduleId);
  return { ok: true };
}

/**
 * Supprime une facture encore brouillon. Une facture numérotée (prête, envoyée ou payée) est
 * définitive : la numérotation ne doit pas avoir de trou (lot 8 ; la base refuse aussi).
 */
export async function deleteInvoice(moduleId: string): Promise<BillingActionState> {
  const invoice = await getInvoiceByModule(moduleId);
  if (!invoice) return { error: NOT_FOUND.invoice };
  if (invoice.status !== "draft") {
    return { error: "Une facture numérotée ne peut pas être supprimée." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("invoice").delete().eq("id", invoice.id);
  if (error) return { error: failure("supprimer la facture", { cause: error }) };
  refresh(moduleId);
  return { ok: true };
}

/**
 * Facturation simple (US-150) : coche ou décoche « Envoyée » / « Payée ». L'état du module suit ;
 * les dates (`invoice_tracking`) sont enregistrées au mieux : sans la table, seule la case compte.
 */
export async function setInvoiceStep(
  moduleId: string,
  box: InvoiceBox,
  checked: boolean,
  date: string | null,
): Promise<BillingActionState> {
  if (box !== "sent" && box !== "paid") return { error: "Case inconnue." };
  const supabase = await createClient();
  const { data: mod } = await supabase
    .from("module")
    .select("iceberg_state")
    .eq("id", moduleId)
    .maybeSingle();
  if (!mod) return { error: NOT_FOUND.module };

  const next = stateAfterToggle(mod.iceberg_state, box, checked);
  if (next !== mod.iceberg_state) {
    const { error } = await supabase
      .from("module")
      .update({ iceberg_state: next })
      .eq("id", moduleId);
    if (error) return { error: failure("enregistrer la facture", { cause: error }) };
  }

  {
    const { data: row, error: rowError } = await supabase
      .from("invoice_tracking")
      .select("sent_on, paid_on")
      .eq("module_id", moduleId)
      .maybeSingle();
    // Sans les dates déjà enregistrées, les réécrire les effacerait.
    if (rowError) return { error: failure("lire les dates de la facture", { cause: rowError }) };
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
    const dates = datesAfterToggle(
      { sentOn: row?.sent_on ?? null, paidOn: row?.paid_on ?? null },
      box,
      checked,
      validDate(date, today),
    );
    const { error: datesError } = await supabase
      .from("invoice_tracking")
      .upsert(
        { module_id: moduleId, sent_on: dates.sentOn, paid_on: dates.paidOn },
        { onConflict: "module_id" },
      );
    if (datesError) {
      refresh(moduleId);
      return {
        error: `La case est enregistrée, mais pas sa date. ${failure("enregistrer la date", { cause: datesError })}`,
      };
    }
  }

  refresh(moduleId);
  return { ok: true };
}
