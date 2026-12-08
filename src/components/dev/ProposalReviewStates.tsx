// Dev-only wrapper for the /dev/add-states kitchen sink: Astro cannot pass callbacks to a hydrated island, so
// this keeps each card's state locally and wires the handlers.
import { useState } from "react";
import ProposalReviewItem from "@/components/lesson/ProposalReviewItem";
import type { DraftItem } from "@/lib/review-draft";

export interface StateCase {
  label: string;
  item: DraftItem;
  allowReject: boolean;
  note?: string;
}

function Case({ label, item: initial, allowReject, note, index }: StateCase & { index: number }) {
  const [item, setItem] = useState(initial);
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-muted-foreground text-sm font-medium">{label}</figcaption>
      <ul>
        <ProposalReviewItem
          item={item}
          index={index}
          disabled={false}
          allowReject={allowReject}
          note={note}
          onEdit={(final) => {
            setItem((current) => ({ ...current, final }));
          }}
          onDecision={(decision) => {
            setItem((current) => ({ ...current, decision }));
          }}
          onRevert={() => {
            setItem((current) => {
              const { word, translation, additionalMeanings, exampleSentence } = current.original;
              return {
                ...current,
                final: { word, translation, additionalMeanings: [...additionalMeanings], exampleSentence },
              };
            });
          }}
        />
      </ul>
    </figure>
  );
}

export default function ProposalReviewStates({ cases }: { cases: StateCase[] }) {
  return (
    <div className="space-y-6">
      {cases.map((c, i) => (
        <Case key={String(i)} {...c} index={i} />
      ))}
    </div>
  );
}
