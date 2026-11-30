import {
  BookMarked,
  CalendarDays,
  Check,
  FileText,
  GraduationCap,
  Library,
  Monitor,
  Receipt,
  Rows3,
  Settings,
  SquareCheckBig,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { GlobalKey, ModuleEntryKey } from "@/lib/nav/places";

/** Icônes monochromes des pages globales : l'élément actif prend l'accent. */
export const NAV_ICONS: Record<GlobalKey, LucideIcon> = {
  dashboard: Sun,
  modules: BookMarked,
  students: GraduationCap,
  library: Library,
  billing: Receipt,
  settings: Settings,
};

/** Icônes des sept entrées d'un module. */
export const MODULE_ICONS: Record<ModuleEntryKey, LucideIcon> = {
  week: CalendarDays,
  sessions: Rows3,
  assessments: SquareCheckBig,
  class: Users,
  space: Monitor,
  program: FileText,
  closing: Check,
};
