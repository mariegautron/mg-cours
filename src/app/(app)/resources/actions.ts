"use server";

import { logFailure, orThrow } from "@/lib/supabase/result";
import { retainResource } from "@/app/(app)/modules/[id]/retained/actions";
import { addCourseResource } from "@/app/(app)/modules/[id]/courses/workspace-actions";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  parseResourceFiles,
  RESOURCE_FILES_BUCKET,
  upsertFile,
  type ResourceFile,
} from "@/lib/resources/files";
import { isResourceKind, TEACHER_KINDS, type ResourceKind } from "@/lib/resources/kind";
import { readResourceForm } from "@/lib/resources/schema";
import { listActiveModules } from "@/lib/modules/queries";
import { searchResources, type SearchExcerpt } from "@/lib/resources/search";
import { createClient } from "@/lib/supabase/server";
import { failure, NOT_FOUND, SESSION_EXPIRED } from "@/lib/messages";

export interface ResourceFormState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function flatten(fieldErrors: Record<string, string[] | undefined>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(fieldErrors).filter(([, v]) => v && v.length) as [string, string[]][],
  );
}

/** « Où l'utiliser ? » : la ressource créée est retenue pour le module choisi (sans doublon). */
async function retainIfAsked(resourceId: string, formData: FormData): Promise<void> {
  const moduleId = String(formData.get("retainModuleId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(moduleId)) return;
  await retainResource(moduleId, resourceId);
}

/**
 * Ouverte depuis une séance : la ressource est ajoutée à la fin de son déroulé (et retenue pour le
 * module), puis on revient à la séance avec « Ressource ajoutée au déroulé ».
 */
async function backToCourse(resourceId: string, formData: FormData): Promise<void> {
  const moduleId = String(formData.get("fromModuleId") ?? "");
  const courseId = String(formData.get("fromCourseId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(moduleId) || !/^[0-9a-f-]{36}$/i.test(courseId)) return;
  const result = await addCourseResource(moduleId, courseId, resourceId);
  if (result.error) return;
  redirect(`/modules/${moduleId}/courses/${courseId}?ajoutee=1#deroule`);
}

export async function createResource(
  _prev: ResourceFormState,
  formData: FormData,
): Promise<ResourceFormState> {
  const parsed = readResourceForm(formData);
  if (!parsed.success) {
    return { fieldErrors: flatten(parsed.error.flatten().fieldErrors) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resource")
    .insert({
      title: parsed.data.title,
      description: parsed.data.description || null,
      content: parsed.data.content || null,
      url: parsed.data.url || null,
      kind: parsed.data.kind,
      audience: parsed.data.audience,
      category: parsed.data.category || null,
      tags: parsed.data.tags,
      status: parsed.data.status,
      intent_note: parsed.data.intentNote?.trim() || null,
    })
    .select("id")
    .single();

  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };

  await retainIfAsked(data.id, formData);
  revalidatePath("/resources");
  await backToCourse(data.id, formData);
  redirect(`/resources/${data.id}`);
}

export async function updateResource(
  id: string,
  _prev: ResourceFormState,
  formData: FormData,
): Promise<ResourceFormState> {
  const parsed = readResourceForm(formData);
  if (!parsed.success) {
    return { fieldErrors: flatten(parsed.error.flatten().fieldErrors) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("resource")
    .update({
      title: parsed.data.title,
      description: parsed.data.description || null,
      content: parsed.data.content || null,
      url: parsed.data.url || null,
      kind: parsed.data.kind,
      audience: parsed.data.audience,
      category: parsed.data.category || null,
      tags: parsed.data.tags,
      status: parsed.data.status,
      intent_note: parsed.data.intentNote?.trim() || null,
    })
    .eq("id", id);

  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };

  revalidatePath("/resources");
  revalidatePath(`/resources/${id}`);
  await backToCourse(id, formData);
  redirect(`/resources/${id}`);
}

export interface AutosaveResult {
  id?: string;
  savedAt?: string;
}

/**
 * Enregistrement automatique côté serveur (maquette « BibCreer ») : dès que le titre et le type sont
 * connus, la ressource existe, « à construire » ; ensuite chaque pause d'écriture la met à jour.
 * Rien n'est enregistré tant que la saisie est incomplète (pas d'erreur affichée : la personne n'a
 * pas demandé d'enregistrer). Le statut d'une ressource existante n'est jamais modifié ici : c'est
 * « Marquer comme prête » qui le change.
 */
export async function autosaveResource(
  id: string | null,
  formData: FormData,
): Promise<AutosaveResult> {
  const parsed = readResourceForm(formData);
  if (!parsed.success) return {};
  const d = parsed.data;
  const fields = {
    title: d.title,
    description: d.description || null,
    content: d.content || null,
    url: d.url || null,
    kind: d.kind,
    audience: d.audience,
    category: d.category || null,
    tags: d.tags,
    intent_note: d.intentNote?.trim() || null,
  };
  const supabase = await createClient();
  const savedAt = new Date().toISOString();
  if (id) {
    const { error } = await supabase.from("resource").update(fields).eq("id", id);
    if (error) return {};
    await retainIfAsked(id, formData);
    return { id, savedAt };
  }
  const { data, error } = await supabase
    .from("resource")
    .insert({ ...fields, status: "progress" })
    .select("id")
    .single();
  if (error || !data) return {};
  await retainIfAsked(data.id, formData);
  revalidatePath("/resources");
  return { id: data.id, savedAt };
}

/** Création rapide d'une ressource « à construire » : un titre et une note d'intention. */
export async function createDraftResource(formData: FormData): Promise<void> {
  const title = String(formData.get("title") ?? "").trim();
  if (!title || title.length > 200) return;
  const intentNote = String(formData.get("intentNote") ?? "")
    .trim()
    .slice(0, 2000);

  const supabase = await createClient();
  const { error } = await supabase.from("resource").insert({
    title,
    status: "progress",
    intent_note: intentNote || null,
  });
  if (error) throw error;
  revalidatePath("/resources");
}

export interface InlineResourceResult {
  error?: string;
  resource?: {
    id: string;
    title: string;
    kind: ResourceKind;
    audience: "students" | "teacher";
    status: "ready" | "progress";
    category: string | null;
  };
}

/**
 * Création d'une ressource depuis le formulaire de séance (US-62) : titre et type suffisent, elle
 * est créée « à construire » (jamais projetée) et se complète ensuite dans Ressources.
 */
export async function createResourceInline(input: {
  title: string;
  kind: string;
}): Promise<InlineResourceResult> {
  const title = input.title.trim();
  if (!title || title.length > 200)
    return { error: "Le titre est obligatoire (200 caractères max)." };
  if (!isResourceKind(input.kind)) return { error: "Choisis un type." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resource")
    .insert({
      title,
      kind: input.kind,
      status: "progress",
      audience: TEACHER_KINDS.includes(input.kind) ? "teacher" : "students",
    })
    .select("id, title, kind, audience, status, category")
    .single();
  if (error || !data || !data.kind) return { error: failure("créer la ressource") };

  revalidatePath("/resources");
  return { resource: { ...data, kind: data.kind } };
}

/**
 * Recherche dans le contenu des ressources actives (sélecteur d'une séance) : le contenu reste côté
 * serveur, le navigateur ne reçoit que les identifiants trouvés et un extrait.
 */
export async function searchResourceContent(
  query: string,
): Promise<{ id: string; excerpt: SearchExcerpt | null }[]> {
  const q = query.trim();
  if (q.length < 2 || q.length > 100) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("resource")
    .select("id, title, description, tags, content")
    .is("archived_at", null);
  return searchResources(data ?? [], q)
    .slice(0, 100)
    .map(({ resource, excerpt }) => ({ id: resource.id, excerpt }));
}

async function setArchived(id: string, archived: boolean) {
  const supabase = await createClient();
  orThrow(
    await supabase
      .from("resource")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", id),
  );
  revalidatePath("/resources");
  revalidatePath(`/resources/${id}`);
}

export async function archiveResource(id: string) {
  "use server";
  await setArchived(id, true);
}

export async function unarchiveResource(id: string) {
  "use server";
  await setArchived(id, false);
}

export async function deleteResource(id: string) {
  "use server";
  const supabase = await createClient();
  const { data: current } = await supabase
    .from("resource")
    .select("files")
    .eq("id", id)
    .maybeSingle();
  const paths = parseResourceFiles(current?.files).map((f) => f.path);
  const { error } = await supabase.from("resource").delete().eq("id", id);
  if (error) throw error;
  if (paths.length)
    logFailure(
      "Fichiers de la ressource",
      await supabase.storage.from(RESOURCE_FILES_BUCKET).remove(paths),
    );
  revalidatePath("/resources");
  redirect("/resources");
}

/**
 * Le fichier part directement du navigateur vers Supabase Storage (les fonctions serveur
 * plafonnent les requêtes à quelques Mo). Cette action l'ajoute ensuite à resource.files.
 */
export async function registerResourceFile(
  resourceId: string,
  file: ResourceFile,
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: SESSION_EXPIRED };
  if (!file.path.startsWith(`${auth.user.id}/${resourceId}/`)) return { error: "Chemin invalide." };

  const storage = supabase.storage.from(RESOURCE_FILES_BUCKET);
  const { data: resource } = await supabase
    .from("resource")
    .select("files")
    .eq("id", resourceId)
    .maybeSingle();
  if (!resource) {
    await storage.remove([file.path]);
    return { error: NOT_FOUND.resource };
  }

  const { files, replacedPath } = upsertFile(parseResourceFiles(resource.files), {
    path: file.path,
    name: file.name.slice(0, 255),
    size: file.size,
    mime: file.mime,
  });
  const { error } = await supabase.from("resource").update({ files: files }).eq("id", resourceId);
  if (error) {
    await storage.remove([file.path]);
    return { error: failure("enregistrer") };
  }
  if (replacedPath) await storage.remove([replacedPath]);

  revalidatePath(`/resources/${resourceId}`);
  return {};
}

export async function deleteResourceFile(resourceId: string, path: string) {
  "use server";
  const supabase = await createClient();
  const { data: resource } = await supabase
    .from("resource")
    .select("files")
    .eq("id", resourceId)
    .maybeSingle();
  if (!resource) return;
  const files = parseResourceFiles(resource.files);
  if (!files.some((f) => f.path === path)) return;

  const { error } = await supabase
    .from("resource")
    .update({ files: files.filter((f) => f.path !== path) })
    .eq("id", resourceId);
  if (error) throw error;
  logFailure(
    "Fichier de la ressource",
    await supabase.storage.from(RESOURCE_FILES_BUCKET).remove([path]),
  );
  revalidatePath(`/resources/${resourceId}`);
}

/** Restaure une ancienne version (l'état courant est sauvegardé par le déclencheur avant écrasement). */
export async function restoreResourceVersion(resourceId: string, versionId: string) {
  "use server";
  const supabase = await createClient();
  const { data: version } = await supabase
    .from("resource_version")
    .select("title, description, content, url, category, tags")
    .eq("id", versionId)
    .eq("resource_id", resourceId)
    .maybeSingle();
  if (!version) return;

  const { error } = await supabase.from("resource").update(version).eq("id", resourceId);
  if (error) throw error;

  revalidatePath("/resources");
  revalidatePath(`/resources/${resourceId}`);
  redirect(`/resources/${resourceId}`);
}

/** Modules proposés par « Ajouter au module… » : lus à l'ouverture, pas recopiés dans chaque ligne de la liste. */
export async function listModuleChoices(): Promise<{ id: string; name: string; year: number }[]> {
  const modules = await listActiveModules();
  return modules.map((m) => ({ id: m.id, name: m.name, year: m.year }));
}

/** « Partir d'une ressource existante » : ce qu'on recopie (jamais ses fichiers ni son historique). */
export interface ResourceSeed {
  title: string;
  kind: string | null;
  category: string | null;
  audience: string;
  description: string | null;
  tags: string[];
  content: string;
}

export async function getResourceSeed(id: string): Promise<ResourceSeed | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("resource")
    .select("title, kind, category, audience, description, tags, content")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    title: data.title,
    kind: data.kind,
    category: data.category,
    audience: data.audience,
    description: data.description,
    tags: data.tags ?? [],
    content: data.content ?? "",
  };
}

/** Ressources proposées pour « Partir d'une ressource existante » (les plus récentes). */
export async function listSeedChoices(): Promise<{ id: string; title: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("resource")
    .select("id, title")
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(100);
  return data ?? [];
}

/**
 * « Dupliquer » : copie complète d'une ressource pour un module proche (contenu, fichiers copiés
 * dans le stockage, tags, liens vers les mêmes questions), retenue pour le module choisi et ajoutée
 * au déroulé de la séance d'origine s'il y en a une ; ouvre l'éditeur de la copie.
 */
export async function duplicateResource(
  resourceId: string,
  _prev: ResourceFormState,
  formData: FormData,
): Promise<ResourceFormState> {
  const moduleId = String(formData.get("moduleId") ?? "");
  const courseId = String(formData.get("courseId") ?? "");
  const UUID = /^[0-9a-f-]{36}$/i;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: SESSION_EXPIRED };
  const { data: source } = await supabase
    .from("resource")
    .select("*")
    .eq("id", resourceId)
    .maybeSingle();
  if (!source) return { error: NOT_FOUND.resource };

  const { data: copy, error } = await supabase
    .from("resource")
    .insert({
      title: `${source.title} (copie)`.slice(0, 200),
      description: source.description,
      content: source.content,
      url: source.url,
      kind: source.kind,
      audience: source.audience,
      category: source.category,
      tags: source.tags,
      status: source.status,
      intent_note: source.intent_note,
    })
    .select("id")
    .single();
  if (error || !copy) return { error: failure("dupliquer la ressource", { cause: error }) };

  // Fichiers : vraie copie dans le dossier de la nouvelle ressource.
  const storage = supabase.storage.from(RESOURCE_FILES_BUCKET);
  const files: ResourceFile[] = [];
  for (const f of parseResourceFiles(source.files)) {
    const path = `${auth.user.id}/${copy.id}/${f.path.split("/").pop()}`;
    const { error: copyError } = await storage.copy(f.path, path);
    if (!copyError) files.push({ ...f, path });
  }
  // Les images du contenu se résolvent par nom dans le dossier de la ressource : mêmes noms ici.
  if (files.length) orThrow(await supabase.from("resource").update({ files }).eq("id", copy.id));

  // Mêmes questions liées (mini-QCM).
  const { data: links } = await supabase
    .from("resource_question")
    .select("question_id")
    .eq("resource_id", resourceId);
  if (links?.length) {
    orThrow(
      await supabase
        .from("resource_question")
        .insert(links.map((l) => ({ resource_id: copy.id, question_id: l.question_id }))),
    );
  }

  // Séance d'origine : seulement si elle appartient au module choisi.
  let inCourse = false;
  if (UUID.test(moduleId)) {
    if (UUID.test(courseId)) {
      inCourse = !(await addCourseResource(moduleId, courseId, copy.id)).error;
    }
    if (!inCourse) await retainResource(moduleId, copy.id);
  }
  revalidatePath("/resources");
  redirect(
    inCourse
      ? `/resources/${copy.id}/edit?module=${moduleId}&course=${courseId}`
      : `/resources/${copy.id}/edit`,
  );
}

/**
 * Recherche dans toute la bibliothèque (ressources actives), titre d'abord : sert à « Partir d'une
 * ressource existante » et à « Chercher dans la bibliothèque » depuis le déroulé.
 */
export async function findLibraryResources(
  query: string,
): Promise<{ id: string; title: string; ready: boolean }[]> {
  const q = query.trim();
  if (q.length < 2 || q.length > 100) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("resource")
    .select("id, title, description, tags, content, status")
    .is("archived_at", null);
  return searchResources(data ?? [], q)
    .slice(0, 20)
    .map(({ resource }) => ({
      id: resource.id,
      title: resource.title,
      ready: resource.status === "ready",
    }));
}

export interface SessionChoice {
  moduleId: string;
  moduleName: string;
  year: number;
  sessions: { id: string; label: string }[];
}

/** Séances des modules en cours, pour « Ajouter à une séance… » (doublon D28). */
export async function listSessionChoices(): Promise<SessionChoice[]> {
  const modules = await listActiveModules();
  if (modules.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("course")
    .select("id, module_id, title, position, session_date")
    .in(
      "module_id",
      modules.map((m) => m.id),
    )
    .order("position");
  return modules
    .map((m) => ({
      moduleId: m.id,
      moduleName: m.name,
      year: m.year,
      sessions: (data ?? [])
        .filter((c) => c.module_id === m.id)
        .map((c, i) => ({
          id: c.id,
          label: `Séance ${i + 1} — ${c.title}${
            c.session_date
              ? ` (${new Date(`${c.session_date}T12:00:00`).toLocaleDateString("fr-FR")})`
              : ""
          }`,
        })),
    }))
    .filter((m) => m.sessions.length > 0);
}

export interface AddToSessionState {
  error?: string;
  done?: string;
}

/**
 * « Ajouter à une séance… » depuis la Bibliothèque : la ressource entre dans le déroulé de la
 * séance choisie (en dernière place). Remplace « Ajouter au module » (doublon D28).
 */
export async function addResourceToSession(
  resourceId: string,
  _state: AddToSessionState,
  formData: FormData,
): Promise<AddToSessionState> {
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId) return { error: "Choisis une séance." };
  const supabase = await createClient();
  const { data: course } = await supabase
    .from("course")
    .select("id, module_id, title")
    .eq("id", courseId)
    .maybeSingle();
  if (!course) return { error: NOT_FOUND.course };
  const res = await addCourseResource(course.module_id, course.id, resourceId);
  if (res.error) return { error: res.error };
  revalidatePath("/resources");
  return { done: `Ajoutée au déroulé de « ${course.title} ».` };
}
