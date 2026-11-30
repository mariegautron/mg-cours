import { cn } from "@/lib/utils";

/** Initiales d'une personne ou d'un groupe dans un rond de 22 px. Décoratif : le nom est à côté. */
export function AvatarInitials({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toLocaleUpperCase("fr"))
    .join("");
  return (
    <span
      aria-hidden
      className={cn(
        "bg-track grid size-5.5 shrink-0 place-items-center rounded-full text-[0.625rem] font-semibold",
        className,
      )}
    >
      {initials}
    </span>
  );
}
