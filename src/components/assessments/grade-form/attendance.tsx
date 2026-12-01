import { MakeupLink } from "@/components/assessments/makeup-link";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ATTENDANCE_HINTS,
  ATTENDANCE_LABELS,
  ATTENDANCE_VALUES,
  excusedGroupHint,
  groupAttendanceLabel,
  groupMemberValue,
  type Attendance,
} from "@/lib/assessments/attendance";
import { formatNumber } from "@/lib/format";

/** Saisie en cours pour un membre d'un groupe. */
export interface MemberDraft {
  attendance: Attendance;
  justification: string;
}

/** Présence d'une personne (note individuelle). */
export function AttendanceFieldset({
  attendance,
  onChange,
  makeupHref,
}: {
  attendance: Attendance;
  onChange: (value: Attendance) => void;
  makeupHref: string | null;
}) {
  return (
    <fieldset className="bg-card space-y-1.5 rounded-xl border p-4 shadow-sm">
      <legend className="font-heading px-1 text-base font-bold">Présence</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {ATTENDANCE_VALUES.map((value) => (
          <label key={value} className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="radio"
              name="attendance"
              value={value}
              checked={attendance === value}
              onChange={() => onChange(value)}
            />
            {ATTENDANCE_LABELS[value]}
          </label>
        ))}
      </div>
      {ATTENDANCE_HINTS[attendance] ? (
        <p className="text-muted-foreground text-xs">
          {ATTENDANCE_HINTS[attendance]}{" "}
          {attendance === "absent_excused" ? <MakeupLink href={makeupHref} /> : null}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Présence de chaque membre et mot pour chacun·e (note de groupe). */
export function MembersFieldset({
  uid,
  members,
  drafts,
  changed,
  groupValue,
  maxScore,
  absenceRule,
  onChange,
}: {
  uid: string;
  members: { id: string; name: string }[];
  drafts: Record<string, MemberDraft>;
  /** Changé dans cet onglet : seule raison d'envoyer les présences. */
  changed: boolean;
  groupValue: number;
  maxScore: number;
  absenceRule: "keep_group_grade" | "makeup";
  onChange: (memberId: string, patch: Partial<MemberDraft>) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">Membres du groupe : qui a fait quoi ?</legend>
      <p className="text-muted-foreground text-xs">
        « Absent·e · 0 » : la note est 0. « {groupAttendanceLabel("absent_excused", absenceRule)} »
        : {excusedGroupHint(absenceRule).toLowerCase()} Les points ne sont jamais retirés à une
        personne : un mot pour elle, facultatif, ne change pas la note.
      </p>
      {changed ? <input type="hidden" name="memberOverrides" value="1" /> : null}
      <ul className="space-y-3">
        {members.map((m) => {
          const st = drafts[m.id];
          const finalValue = groupMemberValue(
            groupValue,
            maxScore,
            { attendance: st.attendance },
            absenceRule,
          );
          return (
            <li key={m.id} className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{m.name}</p>
                <p className="text-sm" aria-live="polite">
                  <strong>{finalValue === null ? "—" : formatNumber(finalValue)}</strong>
                  <span className="text-muted-foreground">
                    {" "}
                    {st.attendance === "absent_unexcused"
                      ? "· absent·e : 0"
                      : st.attendance === "absent_excused"
                        ? finalValue === null
                          ? "· pas de note, rattrapage"
                          : "· note de groupe gardée"
                        : "· = note de groupe"}
                  </span>
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label={`Présence de ${m.name}`}
                className="flex flex-wrap gap-2"
              >
                {ATTENDANCE_VALUES.map((value) => (
                  <label
                    key={value}
                    className="has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-ring hover:bg-muted flex min-h-11 cursor-pointer items-center rounded-md border px-3 text-sm font-medium has-[:focus-visible]:ring-2"
                  >
                    <input
                      type="radio"
                      name={`member_${m.id}_attendance`}
                      value={value}
                      checked={st.attendance === value}
                      onChange={() => onChange(m.id, { attendance: value })}
                      className="sr-only"
                    />
                    {groupAttendanceLabel(value, absenceRule)}
                  </label>
                ))}
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${uid}-why_${m.id}`}>
                  Un mot pour {m.name} (facultatif, elle ou il le lira ; la note ne change pas)
                </Label>
                <Textarea
                  id={`${uid}-why_${m.id}`}
                  name={`member_${m.id}_justification`}
                  value={st.justification}
                  maxLength={1000}
                  rows={3}
                  className="min-h-20 w-full"
                  onChange={(e) => onChange(m.id, { justification: e.target.value })}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** Présences gardées et renvoyées quand elles ne sont pas affichées. */
export function HiddenMembers({
  members,
  drafts,
  changed,
}: {
  members: { id: string; name: string }[];
  drafts: Record<string, MemberDraft>;
  changed: boolean;
}) {
  return (
    <>
      {changed ? <input type="hidden" name="memberOverrides" value="1" /> : null}
      {members.map((m) => (
        <span key={m.id} hidden>
          <input type="hidden" name={`member_${m.id}_attendance`} value={drafts[m.id].attendance} />
          {drafts[m.id].attendance === "present" ? (
            <input
              type="hidden"
              name={`member_${m.id}_justification`}
              value={drafts[m.id].justification}
            />
          ) : null}
        </span>
      ))}
    </>
  );
}
