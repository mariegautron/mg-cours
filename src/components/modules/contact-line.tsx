import "server-only";

import { hashToken } from "@/lib/quiz/token";
import { createAdminClient } from "@/lib/supabase/admin";

/** Propriétaire du lien (espace personnel ou lien de la classe) ; `null` si le lien est inconnu. */
async function ownerOfLink(admin: ReturnType<typeof createAdminClient>, token: string) {
  const hash = hashToken(token);
  for (const table of ["module_student_link", "module_share_link"] as const) {
    const { data, error } = await admin
      .from(table)
      .select("owner_id")
      .eq("token_hash", hash)
      .maybeSingle();
    if (error) throw error;
    if (data) return data.owner_id;
  }
  return null;
}

/**
 * Adresse de contact affichée aux étudiant·es : « E-mail de contact pour les étudiant·es »
 * (Réglages), jamais l'e-mail de facturation. C'est celle du propriétaire du lien. Lien inconnu :
 * seulement s'il n'existe qu'un profil, pour ne jamais donner l'adresse d'une autre personne.
 */
async function contactEmail(token: string | undefined): Promise<string | null> {
  try {
    const admin = createAdminClient();
    const owner = token ? await ownerOfLink(admin, token) : null;
    const profiles = admin.from("teacher_profile").select("student_contact_email");
    const { data, error } = await (owner ? profiles.eq("owner_id", owner) : profiles).limit(2);
    if (error) throw error;
    if (data.length !== 1) return null;
    const email = data[0].student_contact_email?.trim();
    return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  } catch (error) {
    // La page reste utilisable sans cette ligne.
    console.error("Adresse de contact", error instanceof Error ? error.message : "erreur");
    return null;
  }
}

export async function ContactLine({
  tone,
  token,
  className,
}: {
  /** « tu » pour l'espace personnel, « vous » pour le lien de la classe. */
  tone: "tu" | "vous";
  /** Jeton du lien ouvert, pour retrouver la bonne personne. */
  token?: string;
  className?: string;
}) {
  const email = await contactEmail(token);
  if (!email) return null;
  return (
    <p className={className}>
      Une question ? {tone === "tu" ? "Écris" : "Écrivez"} à Marie :{" "}
      <a href={`mailto:${email}`} className="underline underline-offset-2">
        {email}
      </a>
    </p>
  );
}
