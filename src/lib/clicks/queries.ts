import "server-only";

import { countClicks, REPORT_DAYS } from "@/lib/clicks/clicks";
import { createClient } from "@/lib/supabase/server";

const PAGE_SIZE = 1000;

/** Actions les plus utilisées sur la période du rapport ; `null` si la lecture échoue. */
export async function listTopClicks(limit = 20) {
  const supabase = await createClient();
  const since = new Date(Date.now() - REPORT_DAYS * 86_400_000).toISOString();
  const rows: { action: string; page: string }[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("ui_event")
      .select("action, page")
      .gte("at", since)
      .order("at")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      // Les réglages restent utilisables sans ce tableau.
      console.error("Lecture du suivi des clics", error);
      return null;
    }
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return countClicks(rows).slice(0, limit);
}
