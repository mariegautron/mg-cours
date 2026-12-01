import { failure, SESSION_EXPIRED } from "@/lib/messages";
import { mimeOf, safeName } from "@/lib/storage/files";
import { createClient } from "@/lib/supabase/client";

export interface UploadedFile {
  path: string;
  name: string;
  size: number;
  mime: string;
}

export type UploadResult = { ok: true; file: UploadedFile } | { ok: false; error: string };

/**
 * Envoie un fichier du navigateur au stockage privé. Seule exception à la règle « toute écriture
 * passe par le serveur » : une Server Action n'accepte pas les gros fichiers. Le dossier de la
 * personne connectée est imposé par les règles d'accès du stockage ; une Server Action vérifie
 * ensuite le fichier et l'enregistre en base.
 *
 * `pathFor` : chemin complet, à partir de l'identifiant de la personne et d'un nom sans conflit.
 * `replaces` : fichier en attente, retiré une fois le nouveau envoyé.
 */
export async function uploadToStorage(
  bucket: string,
  file: File,
  pathFor: (userId: string, uniqueName: string) => string,
  replaces?: string,
): Promise<UploadResult> {
  try {
    const supabase = createClient();
    // getUser() peut échouer sans que la session soit finie (réseau, verrou) : on relit la session
    // locale avant de conclure à « session expirée ».
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user ?? (await supabase.auth.getSession()).data.session?.user ?? null;
    if (!user) return { ok: false, error: SESSION_EXPIRED };

    const mime = mimeOf(file);
    const path = pathFor(user.id, `${crypto.randomUUID()}-${safeName(file.name)}`);
    const storage = supabase.storage.from(bucket);
    const { error } = await storage.upload(path, file, { contentType: mime });
    if (error) return { ok: false, error: failure("envoyer le fichier", { cause: error }) };
    if (replaces) {
      const { error: removeError } = await storage.remove([replaces]);
      if (removeError) console.error("Ancien fichier non retiré", removeError);
    }
    return { ok: true, file: { path, name: file.name, size: file.size, mime } };
  } catch (cause) {
    return { ok: false, error: failure("envoyer le fichier", { cause }) };
  }
}
