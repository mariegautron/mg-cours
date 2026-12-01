import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { splitDescription } from "@/lib/assessments/expectations";
import { findLevel, levelCommentBase, sortLevels } from "@/lib/assessments/levels";
import type { CriterionWithLevels } from "@/lib/assessments/queries";
import { formatNumber } from "@/lib/format";

interface CriterionProps {
  uid: string;
  c: CriterionWithLevels;
  /** Validé d'office : barème complet, sans saisie. */
  validated: boolean;
  /** Points saisis, en texte (vide : pas encore noté). */
  value: string;
  onValue: (value: string) => void;
  /** Ajoute la description du palier au commentaire. */
  onInsert: (text: string) => void;
  /** Champ de commentaire du critère. */
  comment: React.ReactNode;
  /** Attendus à cocher. */
  expectations: React.ReactNode;
  /** Copies notées au même palier. */
  similar: React.ReactNode;
}

/** Vue « un critère pour toute la classe » : paliers en liste, commentaire à droite. */
function LevelField({ uid, c, value, onValue, onInsert, comment, similar }: CriterionProps) {
  const current = value;
  const numeric = current.trim() === "" ? null : Number(current.replace(",", "."));
  const selected = findLevel(c.levels, numeric);
  // Points enregistrés qui ne correspondent (plus) à aucun palier : proposés tels quels pour
  // qu'enregistrer la note ne les efface jamais.
  const orphan = numeric !== null && Number.isFinite(numeric) && !selected ? numeric : null;
  const base = levelCommentBase(c.label, selected);
  const name = `score_${c.id}`;
  const option = (
    choice: string,
    checked: boolean,
    optionId: string,
    children: React.ReactNode,
  ) => (
    <label
      key={optionId}
      htmlFor={optionId}
      className="hover:bg-muted/50 has-[:checked]:border-primary flex cursor-pointer items-start gap-2 rounded-md border border-transparent p-1.5 text-sm"
    >
      <input
        id={optionId}
        type="radio"
        name={name}
        value={choice}
        checked={checked}
        onChange={() => onValue(choice)}
        className="mt-1"
      />
      <span>{children}</span>
    </label>
  );

  return (
    <fieldset className="space-y-1 sm:col-span-2">
      <legend className="text-sm font-medium">
        {c.label}{" "}
        <span className="text-muted-foreground">
          {c.is_bonus ? `(bonus, jusqu’à +${c.weight})` : `(/${c.weight})`}
        </span>
      </legend>
      {c.reference ? (
        <p className="text-muted-foreground text-xs">Référence : {c.reference}</p>
      ) : null}
      {/* Comparer un critère : paliers compacts à gauche, commentaire à droite (≥ 60 %). */}
      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-1">
          <div className="space-y-0.5">
            {c.levels.map((l) =>
              option(
                String(l.points),
                selected?.id === l.id,
                `${uid}-level_${l.id}`,
                <>
                  <strong>{formatNumber(l.points)} pt</strong>
                  {l.description ? ` — ${l.description}` : ""}
                </>,
              ),
            )}
            {orphan !== null
              ? option(
                  String(orphan),
                  true,
                  `${uid}-orphan_${c.id}`,
                  <>
                    <strong>{formatNumber(orphan)} pt</strong> — saisie précédente, hors des paliers
                    actuels
                  </>,
                )
              : null}
            {option("", current.trim() === "", `${uid}-none_${c.id}`, "Pas encore noté")}
          </div>
          {base ? (
            <Button type="button" size="sm" variant="outline" onClick={() => onInsert(base)}>
              Insérer dans le commentaire
              <span className="sr-only"> la description du palier choisi pour {c.label}</span>
            </Button>
          ) : null}
        </div>
        <div className="min-w-0">{comment}</div>
      </div>
      {similar}
    </fieldset>
  );
}

/** Un critère dans la vue « un critère pour toute la classe ». */
export function CriterionField(props: CriterionProps) {
  const { uid, c, validated, value, onValue, comment, expectations } = props;
  const hintId = `${uid}-hint_${c.id}`;
  if (!validated && c.levels.length > 0) return <LevelField {...props} />;
  return (
    <div className="space-y-1">
      {validated ? (
        <>
          <p className="text-sm leading-none font-medium">
            {c.label} <span className="text-muted-foreground">(/{c.weight})</span>
          </p>
          <p className="text-sm">
            Validé d’office : {formatNumber(c.weight)} / {formatNumber(c.weight)}
          </p>
        </>
      ) : (
        <>
          <Label htmlFor={`${uid}-score_${c.id}`}>
            {c.label}{" "}
            <span className="text-muted-foreground">
              {c.is_bonus ? `(bonus, jusqu’à +${c.weight})` : `(/${c.weight})`}
            </span>
          </Label>
          <Input
            id={`${uid}-score_${c.id}`}
            name={`score_${c.id}`}
            type="number"
            step="0.5"
            min={0}
            max={c.weight}
            value={value}
            onChange={(e) => onValue(e.target.value)}
            aria-describedby={c.reference ? hintId : undefined}
          />
        </>
      )}
      {c.reference ? (
        <p id={hintId} className="text-muted-foreground text-xs">
          Référence : {c.reference}
        </p>
      ) : null}
      {splitDescription(c.description).text ? (
        <details>
          <summary className="text-muted-foreground cursor-pointer text-xs">Voir le barème</summary>
          <p className="text-muted-foreground mt-1 text-xs whitespace-pre-wrap">
            {splitDescription(c.description).text}
          </p>
        </details>
      ) : null}
      {expectations}
      {comment}
    </div>
  );
}

/** Une ligne de la grille complète : paliers en boutons, commentaire replié. */
export function CriterionRow({
  uid,
  c,
  validated,
  value,
  onValue,
  onLevel,
  onInsert,
  comment,
  commentText,
  commentOpen,
  onOpenComment,
  expectations,
  similar,
}: CriterionProps & {
  onLevel: (points: number) => void;
  /** Texte du commentaire, gardé et renvoyé quand le champ est replié. */
  commentText: string;
  commentOpen: boolean;
  onOpenComment: () => void;
}) {
  const current = value;
  const numeric = current.trim() === "" ? null : Number(current.replace(",", "."));
  const selected = findLevel(c.levels, numeric);
  const orphan =
    numeric !== null && Number.isFinite(numeric) && !selected && c.levels.length > 0
      ? numeric
      : null;
  const labelId = `${uid}-ct-${c.id}`;
  const pill =
    "has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-ring hover:bg-muted flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-medium has-[:focus-visible]:ring-2";
  return (
    <li data-crit-row={c.id} className="space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={labelId} className="font-medium">
          {c.label}{" "}
          <span className="text-muted-foreground text-sm font-normal">
            {c.is_bonus
              ? `(bonus, jusqu’à +${c.weight})`
              : `(${c.weight} point${c.weight > 1 ? "s" : ""})`}
          </span>
        </span>
        {validated ? (
          <span className="text-sm">
            Validé d’office : {formatNumber(c.weight)} / {formatNumber(c.weight)}
          </span>
        ) : c.levels.length > 0 ? (
          <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
            {sortLevels(c.levels).map((l) => (
              <label key={l.id} className={pill} title={l.description || undefined}>
                <input
                  type="radio"
                  name={`score_${c.id}`}
                  value={String(l.points)}
                  checked={selected?.id === l.id}
                  onChange={() => onLevel(l.points)}
                  className="sr-only"
                />
                {formatNumber(l.points)}
                <span className="sr-only"> point{l.points > 1 ? "s" : ""}</span>
              </label>
            ))}
            {orphan !== null ? (
              <label className={pill}>
                <input
                  type="radio"
                  name={`score_${c.id}`}
                  value={String(orphan)}
                  checked
                  readOnly
                  className="sr-only"
                />
                {formatNumber(orphan)}
                <span className="sr-only">
                  {" "}
                  point{orphan > 1 ? "s" : ""} (hors des paliers actuels)
                </span>
              </label>
            ) : null}
            <label className={pill}>
              <input
                type="radio"
                name={`score_${c.id}`}
                value=""
                checked={current.trim() === ""}
                onChange={() => onValue("")}
                className="sr-only"
              />
              —<span className="sr-only"> pas encore noté</span>
            </label>
          </div>
        ) : (
          <Input
            name={`score_${c.id}`}
            type="number"
            step="0.5"
            min={0}
            max={c.weight}
            value={current}
            aria-labelledby={labelId}
            onChange={(e) => onValue(e.target.value)}
            className="w-24"
          />
        )}
      </div>
      {expectations}
      {selected?.description ? (
        <p className="text-muted-foreground text-xs">
          ✓ choisi : {selected.description}{" "}
          <button
            type="button"
            className="text-row-action min-h-6 underline underline-offset-2"
            onClick={() => {
              const base = levelCommentBase(c.label, selected);
              if (!base) return;
              onInsert(base);
            }}
          >
            Insérer dans le commentaire
            <span className="sr-only"> la description du palier choisi pour {c.label}</span>
          </button>
        </p>
      ) : null}
      {commentOpen ? (
        <div id={`${uid}-cm-${c.id}`}>{comment}</div>
      ) : (
        <>
          <input type="hidden" name={`comment_${c.id}`} value={commentText} />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-expanded={false}
            onClick={() => onOpenComment()}
          >
            + commentaire<span className="sr-only"> pour {c.label}</span>
          </Button>
        </>
      )}
      {similar}
    </li>
  );
}
