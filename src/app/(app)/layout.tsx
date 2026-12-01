import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ClickTracker } from "@/components/clicks/click-tracker";
import { CLICKS_COOKIE, clicksEnabled } from "@/lib/clicks/clicks";
import { BottomNav } from "@/components/bottom-nav";
import { ModuleNavProvider } from "@/components/modules/module-nav-context";
import { TopBar } from "@/components/nav/top-bar";
import { PlaceNav, PlaceNavProvider } from "@/components/nav/place-nav";
import { OpenOnHash } from "@/components/nav/open-on-hash";
import { GlobalSearch } from "@/components/search/global-search";
import { NavigationStatusProvider } from "@/components/navigation-status";
import { PAGE_FRAME } from "@/components/ui/layouts";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "@/components/offline-banner";
import { ThemeToggle } from "@/components/theme-toggle";
import { chipLabels } from "@/lib/nav/module-chips";
import { loadWorkCounts, type WorkCount } from "@/lib/nav/work-counts";
import { createClient } from "@/lib/supabase/server";
import { isHiddenFromToday, moduleLabels } from "@/lib/dashboard/module-labels";
import { todayInParis } from "@/lib/modules/next-session";
import { isCurrentModule } from "@/lib/modules/current";
import { listCourseProgress } from "@/lib/dashboard/overview-queries";
import { listModules } from "@/lib/modules/queries";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");
  // « Mes modules en cours » de la barre du haut : non archivés, non terminés, non masqués d'Aujourd'hui.
  const allModules = await listModules({ includeArchived: true });
  // Deux modules du même nom (une année sur l'autre) : l'année scolaire partout (jetons et info-bulles).
  const labels = moduleLabels(allModules);
  // « Mes modules en cours » : la même règle qu'Aujourd'hui (`isCurrentModule`), triés par
  // séance la plus proche. Modules non terminés, non masqués.
  const today = todayInParis();
  const in30 = new Date(Date.parse(`${today}T12:00:00Z`) + 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const [progress, { data: nextRows }] = await Promise.all([
    listCourseProgress(),
    supabase
      .from("course")
      .select("module_id, session_date")
      .gte("session_date", today)
      .lte("session_date", in30),
  ]);
  const nextDays = new Map<string, number>();
  for (const c of nextRows ?? []) {
    if (!c.session_date) continue;
    const d = Math.round((Date.parse(c.session_date) - Date.parse(today)) / 86_400_000);
    nextDays.set(c.module_id, Math.min(nextDays.get(c.module_id) ?? Infinity, d));
  }
  const runningModules = allModules
    .filter(
      (m) =>
        !m.archived_at &&
        !m.finished_at &&
        !isHiddenFromToday(m) &&
        isCurrentModule(m, progress.get(m.id) ?? { done: 0, total: 0 }, nextDays.get(m.id) ?? null),
    )
    .sort((a, b) => (nextDays.get(a.id) ?? 999) - (nextDays.get(b.id) ?? 999))
    .map((m) => ({
      id: m.id,
      name: m.name,
      year: `${String(m.year % 100).padStart(2, "0")}-${String((m.year + 1) % 100).padStart(2, "0")}`,
    }));
  const counts = await loadWorkCounts(
    runningModules.map((m) => m.id),
    today,
  ).catch((error: unknown) => {
    // Un compteur illisible ne doit pas empêcher toute l'appli de s'ouvrir.
    console.error("Compteurs de la barre du haut", error);
    return new Map<string, WorkCount>();
  });
  const shortNames = chipLabels(runningModules);
  const chips = runningModules.map((m) => ({
    id: m.id,
    label: shortNames.get(m.id) ?? m.name,
    name: labels.get(m.id) ?? m.name,
    copies: counts.get(m.id)?.copies ?? 0,
    total: counts.get(m.id)?.total ?? 0,
  }));

  const measureClicks = clicksEnabled((await cookies()).get(CLICKS_COOKIE)?.value);

  return (
    <NavigationStatusProvider>
      {measureClicks ? <ClickTracker /> : null}
      {/* Lien d'évitement (RGAA 12.7) : premier élément focusable, visible au focus. */}
      <a
        href="#contenu"
        className="bg-primary text-primary-foreground focus-visible:ring-ring sr-only rounded-lg px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus-visible:ring-3 focus-visible:outline-none"
      >
        Aller au contenu
      </a>
      <ModuleNavProvider>
        <PlaceNavProvider>
          <div data-app-frame className="flex min-h-dvh flex-col">
            <TopBar modules={chips} email={user.email ?? ""} />
            <header className="flex h-14 items-center justify-end gap-2 border-b px-4 md:hidden">
              <GlobalSearch variant="icon" />
              <ThemeToggle />
            </header>
            <OfflineBanner />
            <main
              id="contenu"
              tabIndex={-1}
              className={cn(
                PAGE_FRAME,
                "group/page flex min-w-0 flex-1 flex-col pt-4 pb-20 outline-none md:pt-4.5 md:pb-6",
              )}
            >
              <PlaceNav />
              <OpenOnHash />
              {children}
            </main>
          </div>
          <BottomNav email={user.email ?? ""} />
        </PlaceNavProvider>
      </ModuleNavProvider>
    </NavigationStatusProvider>
  );
}
