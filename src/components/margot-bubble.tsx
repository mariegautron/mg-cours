import { LogoMark } from "@/components/mascot";

/** Bulle de Margot : une par écran au plus, avec une phrase calculée et utile. */
export function MargotBubble({ children }: { children: React.ReactNode }) {
  return (
    <p className="bg-inset-card border-track text-row-action [&_strong]:text-foreground flex max-w-[26.875rem] items-center gap-2.5 rounded-xl border py-1.5 pr-3 pl-1.5 text-[0.8125rem] [&_strong]:font-semibold">
      <LogoMark className="size-7.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
