import { revalidatePath } from "next/cache";

/**
 * Après une écriture dans un module : toutes ses pages, et les pages qui le résument (Aujourd'hui,
 * liste des modules, facturation). Un seul appel, pour ne plus oublier une page.
 */
export function revalidateModule(moduleId: string): void {
  revalidatePath(`/modules/${moduleId}`, "layout");
  revalidatePath("/modules");
  revalidatePath("/dashboard");
  revalidatePath("/billing");
}
