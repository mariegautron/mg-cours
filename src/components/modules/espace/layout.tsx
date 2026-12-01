import { frDate } from "@/lib/fr-time";
import Link from "next/link";
import { ContactLine } from "@/components/modules/contact-line";
import { listDocuments } from "@/lib/modules/espace";
import { type EspaceData, type EspaceSection } from "@/components/modules/espace/shared";

export function EspaceLayout({
  data,
  current,
  children,
}: {
  data: EspaceData;
  current: EspaceSection;
  children: React.ReactNode;
}) {
  const { base, espace, frise, results } = data;
  const items: { key: EspaceSection; label: string; href: string; show: boolean }[] = [
    { key: "accueil", label: "Accueil", href: base, show: true },
    {
      key: "evaluation",
      label: "Évaluations",
      href: `${base}/evaluation`,
      show: !!espace?.evaluations.length,
    },
    { key: "cours", label: "Cours", href: `${base}/cours`, show: !!espace?.courses.length },
    {
      key: "documents",
      label: "Documents",
      href: `${base}/documents`,
      show: listDocuments(espace).length > 0,
    },
    { key: "projet", label: "Projet", href: `${base}/projet`, show: !!espace?.brief },
    { key: "notes", label: "Notes et corrigés", href: `${base}/notes`, show: true },
  ];
  return (
    <div className="mx-auto min-h-dvh max-w-[90rem] lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#contenu"
        className="focus:bg-background sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:border focus:p-3"
      >
        Aller au contenu
      </a>
      <aside className="border-b p-4 lg:border-r lg:border-b-0 lg:p-6 [@media(max-height:500px)]:py-2">
        <div className="lg:sticky lg:top-6">
          <p className="text-muted-foreground text-[0.8125rem] font-medium max-lg:hidden">
            Mon espace
          </p>
          {/* Téléphone : en-tête d'une ligne ; les onglets sont fixés en bas de l'écran (lot 5, 27). */}
          <p className="font-heading mt-1 text-lg leading-tight font-bold max-lg:mt-0 max-lg:truncate max-lg:text-base [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:text-base">
            <span className="lg:hidden">Mon espace · </span>
            {frise.moduleName}
          </p>
          <nav
            aria-label="Espace étudiant·e"
            className="max-lg:bg-background mt-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:mt-0 max-lg:border-t max-lg:px-1 max-lg:pb-[env(safe-area-inset-bottom)]"
          >
            <ul className="flex flex-wrap gap-2 max-lg:flex-nowrap max-lg:justify-around max-lg:gap-0 lg:flex-col lg:gap-1">
              {items
                .filter((i) => i.show)
                .map((i) => (
                  <li key={i.key}>
                    <Link
                      href={i.href}
                      aria-current={i.key === current ? "page" : undefined}
                      className={`focus-visible:ring-ring flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none max-lg:min-h-12 max-lg:px-1 max-lg:text-[0.6875rem] ${
                        i.key === current ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                      }`}
                    >
                      {i.key === "notes" ? (
                        <>
                          <span className="lg:hidden">Notes</span>
                          <span className="max-lg:hidden">{i.label}</span>
                        </>
                      ) : (
                        i.label
                      )}
                      {i.key === "notes" && results.length ? (
                        <span className="text-xs font-normal">{results.length}</span>
                      ) : null}
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
          {data.publishedAt ? (
            <p className="text-muted-foreground mt-6 hidden text-xs lg:block">
              Mise à jour le {frDate(data.publishedAt)}.
            </p>
          ) : null}
        </div>
      </aside>
      <div className="min-w-0">
        <main id="contenu" tabIndex={-1} className="p-4 outline-none lg:p-10">
          {children}
        </main>
        <div className="text-muted-foreground space-y-1 border-t px-4 py-3 text-xs max-lg:pb-24 lg:px-10">
          <ContactLine tone="tu" token={data.token} />
          <p>Ce lien est personnel : ne le partage pas.</p>
        </div>
      </div>
    </div>
  );
}
