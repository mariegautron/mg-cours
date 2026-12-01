import { cn } from "@/lib/utils";

/** Bloc replié : une ligne avec son résumé, qui s'ouvre sur place. */
export function Fold({
  id,
  title,
  hint,
  className,
  children,
}: {
  /** Ancre du contenu : un lien vers elle ouvre le bloc (`OpenOnHash` ouvre les parents). */
  id?: string;
  title: React.ReactNode;
  /** Résumé sur la ligne : un nombre, ou le début du texte. */
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details className={cn("bg-card rounded-xl border px-4", className)}>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
        {title}
        {hint ? <span className="text-muted-foreground font-normal"> · {hint}</span> : null}
      </summary>
      <div id={id} className="space-y-3 pb-4">
        {children}
      </div>
    </details>
  );
}
