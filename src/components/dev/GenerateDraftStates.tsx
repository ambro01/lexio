// Dev-only wrapper for the /dev/generate-states kitchen sink: Astro cannot pass callbacks to a hydrated island, so
// this keeps the draft and the PDF results locally and wires the handlers of the /generate presentational pieces.
import { useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import { DoneSummary, DraftHeader, DraftNotices } from "@/components/lesson/LessonGenerator";
import PdfLessonInput, { type PdfText } from "@/components/lesson/PdfLessonInput";
import ProposalReviewItem from "@/components/lesson/ProposalReviewItem";
import TooEasyGroup from "@/components/lesson/TooEasyGroup";
import { generationNotices } from "@/lib/ai/generation-notices";
import {
  DRAFT_VERSION,
  counts,
  editItem,
  rejectTooEasy,
  revertItem,
  setDecision,
  tooEasyEligibleCount,
  tooEasyIndexes,
  undoTooEasy,
  type DraftItem,
  type ReviewDraft,
} from "@/lib/review-draft";
import type { CefrLevel } from "@/types";

interface Props {
  items: DraftItem[];
  level: CefrLevel | null;
  pdf: { label: string; result: PdfText }[];
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-muted-foreground text-sm font-medium">{label}</figcaption>
      {children}
    </figure>
  );
}

function PdfCard({ label, result: initial }: { label: string; result: PdfText }) {
  const [result, setResult] = useState<PdfText | null>(initial);
  return (
    <Labelled label={label}>
      <PdfLessonInput disabled={false} result={result} onText={setResult} />
    </Labelled>
  );
}

function noop() {
  return undefined;
}

export default function GenerateDraftStates({ items, level, pdf }: Props) {
  const [draft, setDraft] = useState<ReviewDraft>({
    version: DRAFT_VERSION,
    tagName: "Lekcja 12 — podróże",
    model: "dev",
    level,
    createdAt: "2026-12-08T00:00:00.000Z",
    items,
  });
  const { toSave, rejected, tooEasyRejected } = counts(draft);
  const tooEasy = tooEasyIndexes(draft);
  const inGroup = new Set(tooEasy);

  const renderItem = (index: number) => {
    const item = draft.items.at(index);
    if (!item) {
      return null;
    }
    return (
      <ProposalReviewItem
        key={`${String(index)}-${item.original.word}`}
        item={item}
        index={index}
        disabled={false}
        onEdit={(final) => {
          setDraft((current) => editItem(current, index, final));
        }}
        onDecision={(decision) => {
          setDraft((current) => setDecision(current, index, decision));
        }}
        onRevert={() => {
          setDraft((current) => revertItem(current, index));
        }}
      />
    );
  };

  return (
    <div className="space-y-8">
      <Labelled label="Pasek szkicu — zestaw gotowy do zapisu">
        <DraftHeader
          tagName={draft.tagName}
          toSave={toSave}
          rejected={rejected}
          acceptable={true}
          saving={false}
          onAccept={noop}
          onDiscard={noop}
        />
      </Labelled>
      <Labelled label="Pasek szkicu — blokada (propozycja do poprawy)">
        <DraftHeader
          tagName={draft.tagName}
          toSave={toSave}
          rejected={rejected}
          acceptable={false}
          saving={false}
          onAccept={noop}
          onDiscard={noop}
        />
      </Labelled>
      <Labelled label="Pasek szkicu — zapisywanie (loading)">
        <DraftHeader
          tagName={draft.tagName}
          toSave={toSave}
          rejected={rejected}
          acceptable={true}
          saving={true}
          onAccept={noop}
          onDiscard={noop}
        />
      </Labelled>

      <Labelled label="Komunikaty nad szkicem: znane słowa, niepoprawne propozycje, nieudane sprawdzenie i podpowiedź poziomu">
        <div className="space-y-2">
          <DraftNotices
            lines={generationNotices({
              remaining: items.length,
              skippedKnown: 3,
              invalid: 2,
              knownLookup: "failed",
            })}
          />
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Info className="size-4 shrink-0" />
            <a href="/profile" className="text-primary hover:underline">
              Ustaw swój poziom w profilu, aby grupować zbyt łatwe słowa
            </a>
          </p>
        </div>
      </Labelled>

      <Labelled label="Grupa „Za łatwe” (odrzuć wszystkie, cofnij) i lista propozycji">
        <div className="space-y-4">
          {tooEasy.length > 0 && (
            <TooEasyGroup
              items={draft.items}
              indexes={tooEasy}
              rejectedCount={tooEasyRejected}
              eligibleCount={tooEasyEligibleCount(draft)}
              disabled={false}
              onRejectAll={() => {
                setDraft(rejectTooEasy);
              }}
              onUndo={() => {
                setDraft(undoTooEasy);
              }}
              renderItem={renderItem}
            />
          )}
          <ul className="space-y-3">
            {draft.items.map((_, index) => (inGroup.has(index) ? null : renderItem(index)))}
          </ul>
        </div>
      </Labelled>

      {pdf.map((entry) => (
        <PdfCard key={entry.label} label={entry.label} result={entry.result} />
      ))}

      <Labelled label="Zapisano lekcję (done)">
        <DoneSummary tagName={draft.tagName} result={{ created: 5, merged: 2, rejected: 1 }} onNewLesson={noop} />
      </Labelled>
    </div>
  );
}
