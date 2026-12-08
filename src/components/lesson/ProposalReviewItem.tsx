import { useState, type ReactNode } from "react";
import { Ban, Check, CircleAlert, Pencil, RotateCcw, Undo2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MAX_TEXT_CHARS, MAX_WORD_CHARS } from "@/lib/ai/outcomes";
import { isEdited, itemProblem, type DraftItem } from "@/lib/review-draft";
import type { ProposalContent, ProposalDecision } from "@/types";

interface Props {
  item: DraftItem;
  index: number;
  disabled: boolean;
  onEdit: (final: ProposalContent) => void;
  /** Not needed when `allowReject` is false (a manual card has no decision to change). */
  onDecision?: (decision: ProposalDecision) => void;
  onRevert: () => void;
  /** Shows the reject buttons; false for a manual card, which is saved or discarded, not rejected. */
  allowReject?: boolean;
  /** An extra note under the word, e.g. "poprawione z: went". */
  note?: string;
}

const REJECT_LABELS: Record<Exclude<ProposalDecision, "accept">, string> = {
  reject_known: "Znam / nieprzydatne",
  reject_wrong: "Błędne",
  // Set only by the bulk action of the "too easy" group; there is no per-item button for it.
  reject_too_easy: "Za łatwe",
};

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-muted-foreground block text-xs">
        {label}
      </label>
      {children}
    </div>
  );
}

export default function ProposalReviewItem({
  item,
  index,
  disabled,
  onEdit,
  onDecision,
  onRevert,
  allowReject = true,
  note,
}: Props) {
  const [editing, setEditing] = useState(false);
  const { original, final, decision } = item;
  const edited = isEdited(item);
  const problem = itemProblem(item);
  const idPrefix = `proposal-${String(index)}`;
  const problemId = `${idPrefix}-problem`;
  // contentProblem checks empty word/translation first, then the meanings rules; the example is never checked.
  const emptyWord = final.word.trim() === "";
  const emptyTranslation = final.translation.trim() === "";
  const fieldProps = (invalid: boolean) =>
    problem ? { "aria-describedby": problemId, ...(invalid && { "aria-invalid": true as const }) } : {};

  if (decision !== "accept") {
    return (
      <li className="border-border bg-card flex items-center gap-3 rounded-xl border px-4 py-2 text-sm">
        <span className="text-muted-foreground min-w-0 flex-1 truncate line-through">{original.word}</span>
        <Badge variant="secondary">{REJECT_LABELS[decision]}</Badge>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => {
            onDecision?.("accept");
          }}
        >
          <Undo2 />
          Cofnij
        </Button>
      </li>
    );
  }

  const reject = (next: Exclude<ProposalDecision, "accept">) => {
    setEditing(false);
    onDecision?.(next);
  };

  return (
    <li className={`bg-card space-y-3 rounded-xl border p-4 ${problem ? "border-destructive/60" : "border-border"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-foreground text-lg font-semibold break-words">{final.word || original.word}</span>
        <Badge variant="secondary">{original.cefr}</Badge>
        {original.inCollection && <Badge variant="outline">W kolekcji — dostanie tag</Badge>}
        {edited && (
          <Badge variant="outline" className="text-primary">
            poprawione
          </Badge>
        )}
      </div>
      {note && <p className="text-muted-foreground text-xs">{note}</p>}

      {editing ? (
        <div className="space-y-3">
          <Field id={`${idPrefix}-word`} label="Słowo">
            <Input
              id={`${idPrefix}-word`}
              {...fieldProps(emptyWord)}
              disabled={disabled}
              value={final.word}
              maxLength={MAX_WORD_CHARS}
              onChange={(e) => {
                onEdit({ ...final, word: e.target.value });
              }}
            />
          </Field>
          <Field id={`${idPrefix}-translation`} label="Tłumaczenie">
            <Input
              id={`${idPrefix}-translation`}
              {...fieldProps(emptyTranslation)}
              disabled={disabled}
              value={final.translation}
              maxLength={MAX_TEXT_CHARS}
              onChange={(e) => {
                onEdit({ ...final, translation: e.target.value });
              }}
            />
          </Field>
          <Field id={`${idPrefix}-meanings`} label="Inne znaczenia (jedno w linii)">
            <Textarea
              id={`${idPrefix}-meanings`}
              {...fieldProps(!emptyWord && !emptyTranslation)}
              disabled={disabled}
              value={final.additionalMeanings.join("\n")}
              rows={3}
              onChange={(e) => {
                onEdit({ ...final, additionalMeanings: e.target.value.split("\n") });
              }}
            />
          </Field>
          <Field id={`${idPrefix}-example`} label="Przykład">
            <Textarea
              id={`${idPrefix}-example`}
              {...fieldProps(false)}
              disabled={disabled}
              value={final.exampleSentence}
              maxLength={MAX_TEXT_CHARS}
              rows={2}
              onChange={(e) => {
                onEdit({ ...final, exampleSentence: e.target.value });
              }}
            />
          </Field>
        </div>
      ) : (
        <div className="space-y-1 text-sm">
          <p className="text-foreground">{final.translation || "—"}</p>
          {final.additionalMeanings.some((meaning) => meaning.trim() !== "") && (
            <p className="text-muted-foreground">
              Inne znaczenia:{" "}
              {final.additionalMeanings
                .map((meaning) => meaning.trim())
                .filter((meaning) => meaning !== "")
                .join(", ")}
            </p>
          )}
          {final.exampleSentence.trim() !== "" && (
            <p className="text-muted-foreground italic">{final.exampleSentence}</p>
          )}
        </div>
      )}

      {problem && (
        <p id={problemId} className="text-destructive flex items-center gap-1 text-xs">
          <CircleAlert className="size-3" />
          {problem}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {editing ? (
          <>
            <Button
              type="button"
              size="sm"
              disabled={disabled}
              onClick={() => {
                setEditing(false);
              }}
            >
              <Check />
              Gotowe
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={disabled || !edited} onClick={onRevert}>
              <RotateCcw />
              Przywróć oryginał
            </Button>
          </>
        ) : (
          !original.inCollection && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                setEditing(true);
              }}
            >
              <Pencil />
              Edytuj
            </Button>
          )
        )}
        {allowReject && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                reject("reject_known");
              }}
            >
              <Ban />
              {REJECT_LABELS.reject_known}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                reject("reject_wrong");
              }}
            >
              <X />
              {REJECT_LABELS.reject_wrong}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
