import { Lock } from "lucide-react";

/** Case « Privé » d'une observation (champ `isPrivate` du formulaire). */
export function PrivateCheckbox(
  props: Omit<React.ComponentProps<"input">, "type" | "name" | "className">,
) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" name="isPrivate" className="size-4 shrink-0" {...props} />
      <Lock aria-hidden className="size-4 shrink-0" />
      <span>Privé : jamais repris (ni appréciation, ni export, ni espace étudiant)</span>
    </label>
  );
}

/** Marque d'une observation privée : cadenas et mot. */
export function PrivateMark() {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs font-semibold">
      <Lock aria-hidden className="size-3.5" />
      Privé
    </span>
  );
}
