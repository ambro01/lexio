import { useId, useState, type ReactNode } from "react";
import { Ban, ChevronRight, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { itemProblem, type DraftItem } from "@/lib/review-draft";
import { cn } from "@/lib/utils";

interface Props {
  /** All draft items; `indexes` picks the ones in the group. */
  items: DraftItem[];
  /** Original indexes (in `items`) of the too-easy proposals, in their original order. */
  indexes: number[];
  /** How many items are currently rejected as "too easy" by the bulk action. */
  rejectedCount: number;
  /** How many items the bulk reject would reject now (`tooEasyEligibleCount`). */
  eligibleCount: number;
  disabled: boolean;
  onRejectAll: () => void;
  onUndo: () => void;
  /** Renders one review item by its original index, the same way as in the main list. */
  renderItem: (index: number) => ReactNode;
}

/** The collapsed "too easy" group (FR-014): proposals below the user's level, with one bulk reject and one undo. */
export default function TooEasyGroup({
  items,
  indexes,
  rejectedCount,
  eligibleCount,
  disabled,
  onRejectAll,
  onUndo,
  renderItem,
}: Props) {
  // Open/closed is view state only; it is not stored in the draft.
  const [open, setOpen] = useState(false);
  const listId = useId();
  // An item that blocks "Akceptuj zestaw" must never be hidden: the group stays open while one needs fixing.
  const problems = indexes.filter((index) => {
    const item = items.at(index);
    return item !== undefined && itemProblem(item) !== null;
  }).length;
  const expanded = open || problems > 0;

  return (
    <section className="border-border bg-muted space-y-3 rounded-xl border p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => {
            setOpen((current) => !current);
          }}
          className="text-foreground hover:text-primary focus-visible:ring-ring/50 flex items-center gap-2 rounded-md py-1 text-left text-sm font-semibold outline-none focus-visible:ring-3"
        >
          <ChevronRight className={cn("size-4 shrink-0 transition-transform", expanded && "rotate-90")} />
          Za łatwe dla Ciebie ({indexes.length})
          {problems > 0 && <span className="text-destructive font-normal">· do poprawy: {problems}</span>}
        </button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || eligibleCount === 0}
          onClick={onRejectAll}
        >
          <Ban />
          Odrzuć wszystkie jako Za łatwe
        </Button>
      </div>

      {rejectedCount > 0 && (
        <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm" role="status">
          <span className="flex-1">Odrzucono {rejectedCount} jako Za łatwe</span>
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onUndo}>
            <Undo2 />
            Cofnij
          </Button>
        </div>
      )}

      {/* Kept mounted while collapsed, so an item being edited keeps its state. */}
      <ul id={listId} hidden={!expanded} className="space-y-3">
        {indexes.map((index) => renderItem(index))}
      </ul>
    </section>
  );
}
