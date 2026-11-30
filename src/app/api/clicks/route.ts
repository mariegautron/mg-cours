import { cookies } from "next/headers";

import { CLICKS_COOKIE, clicksEnabled, clicksSchema, RETENTION_DAYS } from "@/lib/clicks/clicks";
import { createClient } from "@/lib/supabase/server";

/**
 * Enregistre un lot de clics. Un Route Handler plutôt qu'une Server Action : l'envoi ne passe pas
 * dans la file des actions de la page, et part aussi quand on la quitte.
 */
export async function POST(request: Request) {
  if (!clicksEnabled((await cookies()).get(CLICKS_COOKIE)?.value))
    return new Response(null, { status: 204 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new Response(null, { status: 401 });

  const parsed = clicksSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { error } = await supabase.from("ui_event").insert(parsed.data);
  if (error) {
    console.error("Enregistrement des clics", error);
    return new Response(null, { status: 500 });
  }
  const limit = new Date(Date.now() - RETENTION_DAYS * 86_400_000).toISOString();
  const { error: purgeError } = await supabase.from("ui_event").delete().lt("at", limit);
  if (purgeError) console.error("Purge des clics", purgeError);
  return new Response(null, { status: 204 });
}
