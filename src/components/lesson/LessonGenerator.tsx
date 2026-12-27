import { useEffect, useId, useRef, useState } from "react";
import { Info, Save, Sparkles, Trash2 } from "lucide-react";
import { ErrorBox, Spinner, requestJson } from "@/components/collection/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useReviewDraft } from "@/components/hooks/useReviewDraft";
import PdfLessonInput, { type PdfText } from "@/components/lesson/PdfLessonInput";
import ProposalReviewItem from "@/components/lesson/ProposalReviewItem";
import TooEasyGroup from "@/components/lesson/TooEasyGroup";
import { generationNotices } from "@/lib/ai/generation-notices";
import { MAX_TAG_CHARS } from "@/lib/ai/outcomes";
import { countWords } from "@/lib/ai/proposals";
import { tagFromFileName } from "@/lib/pdf/lesson-text";
import {
  canAccept,
  counts,
  createDraft,
  editItem,
  rejectTooEasy,
  tooEasyEligibleCount,
  revertItem,
  setDecision,
  toAcceptRequest,
  tooEasyIndexes,
  undoTooEasy,
  type ReviewDraft,
} from "@/lib/review-draft";
import { canRetry, cn, isRecord, nextTabIndex } from "@/lib/utils";
import type { AcceptSetResult, CefrLevel, GenerationMeta, ReviewProposal } from "@/types";

interface Props {
  userId: string;
  tagNames: string[];
  maxWords: number;
  /** The profile level; stored in each new draft, so a later profile change does not regroup an open one. */
  level: CefrLevel | null;
}

type Stage =
  | { name: "idle" }
  | { name: "generating" }
  | { name: "saving" }
  | { name: "done"; result: AcceptSetResult; tagName: string };

type Source = "text" | "pdf";

const SOURCES: Source[] = ["text", "pdf"];
const SOURCE_LABELS: Record<Source, string> = { text: "Tekst", pdf: "PDF" };

const NO_PROPOSALS = "AI nie znalazło słów do nauki w tym tekście.";

/** A failed request: its message, and whether repeating it can help (`canRetry`). */
interface RequestError {
  message: string;
  retry: boolean;
}

interface GenerationResponse {
  proposals: ReviewProposal[];
  /** The optional fields feed `generationNotices`; an older server may not send them. */
  meta: Pick<GenerationMeta, "model"> & Partial<Pick<GenerationMeta, "skippedKnown" | "invalid" | "knownLookup">>;
}

function isGenerationResponse(body: unknown): body is GenerationResponse {
  return (
    isRecord(body) &&
    Array.isArray(body.proposals) &&
    isRecord(body.meta) &&
    typeof body.meta.model === "string" &&
    (body.meta.skippedKnown === undefined || typeof body.meta.skippedKnown === "number") &&
    (body.meta.invalid === undefined || typeof body.meta.invalid === "number") &&
    (body.meta.knownLookup === undefined || typeof body.meta.knownLookup === "string")
  );
}

function isAcceptSetResult(body: unknown): body is AcceptSetResult {
  return (
    isRecord(body) &&
    typeof body.created === "number" &&
    typeof body.merged === "number" &&
    typeof body.rejected === "number"
  );
}

/** The lines above the draft review saying that the list is incomplete or may contain known words. */
export function DraftNotices({ lines }: { lines: string[] }) {
  return lines.map((line) => (
    <p key={line} className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
      <Info className="size-4 shrink-0" />
      {line}
    </p>
  ));
}

/** The sticky bar above the draft review: tag, counts and the set actions. */
export function DraftHeader({
  tagName,
  toSave,
  rejected,
  acceptable,
  saving,
  onAccept,
  onDiscard,
}: {
  tagName: string;
  toSave: number;
  rejected: number;
  acceptable: boolean;
  saving: boolean;
  onAccept: () => void;
  onDiscard: () => void;
}) {
  // A solid background role: card/muted are translucent under .dark, so scrolled cards would show through.
  return (
    <div className="border-border bg-background/80 sticky top-0 z-10 -mx-4 space-y-3 border-b px-4 py-3 backdrop-blur-md sm:mx-0 sm:rounded-xl sm:border">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          Tag: <span className="text-foreground font-semibold">{tagName}</span>
        </p>
        <p className="text-muted-foreground text-xs">
          Do zapisania: {toSave} · Odrzucone: {rejected}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={saving || !acceptable} onClick={onAccept} className="flex-1 sm:flex-none">
          {saving ? <Spinner /> : <Save className="size-4" />}
          Akceptuj zestaw ({toSave})
        </Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onDiscard}>
          <Trash2 className="size-4" />
          Odrzuć szkic
        </Button>
      </div>
      {!acceptable && <p className="text-destructive text-xs">Popraw zaznaczone propozycje, aby zapisać zestaw.</p>}
    </div>
  );
}

/** The summary after a saved set. */
export function DoneSummary({
  tagName,
  result,
  onNewLesson,
}: {
  tagName: string;
  result: AcceptSetResult;
  onNewLesson: () => void;
}) {
  const { created, merged, rejected } = result;
  return (
    <div className="space-y-4">
      <p className="text-foreground text-lg font-semibold">Zapisano lekcję „{tagName}”.</p>
      <p className="text-muted-foreground text-sm">
        Nowe fiszki: {created} · Dodano tag do istniejących: {merged} · Odrzucone: {rejected}
      </p>
      <Button type="button" onClick={onNewLesson}>
        <Sparkles className="size-4" />
        Nowa lekcja
      </Button>
    </div>
  );
}

function useElapsedSeconds(running: boolean): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) {
      return;
    }
    const started = Date.now();
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => {
      clearInterval(interval);
      setElapsed(0);
    };
  }, [running]);
  return elapsed;
}

export default function LessonGenerator({ userId, tagNames, maxWords, level }: Props) {
  const { draft, ready, setDraft, clearDraft } = useReviewDraft(userId);
  const [tagName, setTagName] = useState("");
  const [text, setText] = useState("");
  const [source, setSource] = useState<Source>("text");
  const [pdf, setPdf] = useState<PdfText | null>(null);
  const [stage, setStage] = useState<Stage>({ name: "idle" });
  const [generateError, setGenerateError] = useState<RequestError | null>(null);
  const [emptyNotices, setEmptyNotices] = useState<string[]>([]);
  // Transient: shown above the draft review, not stored with the draft and not restored on reload.
  const [draftNotices, setDraftNotices] = useState<string[]>([]);
  const [acceptError, setAcceptError] = useState<RequestError | null>(null);
  const mounted = useRef(true);
  const tabRefs = useRef<Partial<Record<Source, HTMLButtonElement | null>>>({});
  // Form-field ids, unique per instance so two generators on one page (the kitchen sink) do not share them.
  // The review cards (ProposalReviewItem) still build ids from the list index.
  const baseId = useId();
  const ids = {
    tag: `${baseId}-tag`,
    tagSuggestions: `${baseId}-tag-suggestions`,
    text: `${baseId}-text`,
    tab: (tab: Source) => `${baseId}-tab-${tab}`,
    panel: (tab: Source) => `${baseId}-panel-${tab}`,
  };

  const elapsedSeconds = useElapsedSeconds(stage.name === "generating");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const words = countWords(text);
  const overLimit = words > maxWords;
  const generating = stage.name === "generating";
  const saving = stage.name === "saving";
  const hasInput = source === "text" ? words > 0 && !overLimit : pdf !== null;
  const canGenerate = !generating && tagName.trim() !== "" && hasInput;

  function onPdfText(result: PdfText | null) {
    setPdf(result);
    if (result) {
      setTagName((current) => (current.trim() === "" ? tagFromFileName(result.fileName) : current));
    }
  }

  async function generate() {
    const lessonTag = tagName.trim().replace(/\s+/g, " ");
    const lessonText = source === "text" ? text : (pdf?.text ?? "");
    setGenerateError(null);
    setEmptyNotices([]);
    setDraftNotices([]);
    setStage({ name: "generating" });
    // No model is sent: the server uses the profile model (or the default) and reports it in meta.
    const result = await requestJson("/api/ai/proposals", "POST", { text: lessonText }, isGenerationResponse);
    if (!mounted.current) {
      return;
    }
    setStage({ name: "idle" });
    if (!result.ok) {
      setGenerateError({ message: result.message, retry: canRetry(result.status) });
      return;
    }
    const { skippedKnown, invalid, knownLookup } = result.data.meta;
    const remaining = result.data.proposals.length;
    const lines = generationNotices({ remaining, skippedKnown, invalid, knownLookup });
    if (remaining === 0) {
      setEmptyNotices(lines.length > 0 ? lines : [NO_PROPOSALS]);
      return;
    }
    setDraftNotices(lines);
    setAcceptError(null);
    setDraft(createDraft(lessonTag, result.data.meta.model, level, result.data.proposals));
  }

  async function accept(current: ReviewDraft) {
    setAcceptError(null);
    setStage({ name: "saving" });
    const result = await requestJson("/api/proposal-sets", "POST", toAcceptRequest(current), isAcceptSetResult);
    if (!mounted.current) {
      return;
    }
    if (!result.ok) {
      setStage({ name: "idle" });
      setAcceptError({ message: result.message, retry: canRetry(result.status) });
      return;
    }
    clearDraft();
    setDraftNotices([]);
    setStage({ name: "done", result: result.data, tagName: current.tagName });
  }

  function discard() {
    if (window.confirm("Odrzucić szkic? Propozycje z tej lekcji zostaną utracone i nic nie zostanie zapisane.")) {
      setAcceptError(null);
      setDraftNotices([]);
      clearDraft();
    }
  }

  function startNewLesson() {
    setTagName("");
    setText("");
    setPdf(null);
    setGenerateError(null);
    setEmptyNotices([]);
    setDraftNotices([]);
    setStage({ name: "idle" });
  }

  if (!ready) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
        <Spinner />
        Ładowanie…
      </p>
    );
  }

  if (stage.name === "done") {
    return <DoneSummary tagName={stage.tagName} result={stage.result} onNewLesson={startNewLesson} />;
  }

  if (draft) {
    const { toSave, rejected, tooEasyRejected } = counts(draft);
    const acceptable = canAccept(draft);
    const tooEasy = tooEasyIndexes(draft);
    const inGroup = new Set(tooEasy);
    // Handlers use the item's index in draft.items, never its position in the main list or the group.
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
          disabled={saving}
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
      <div className="space-y-4">
        <DraftHeader
          tagName={draft.tagName}
          toSave={toSave}
          rejected={rejected}
          acceptable={acceptable}
          saving={saving}
          onAccept={() => {
            void accept(draft);
          }}
          onDiscard={discard}
        />

        {acceptError && (
          <ErrorBox
            message={acceptError.message}
            retryDisabled={saving || !acceptable}
            onRetry={
              acceptError.retry
                ? () => {
                    void accept(draft);
                  }
                : undefined
            }
          />
        )}

        <DraftNotices lines={draftNotices} />

        {draft.level === null && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Info className="size-4 shrink-0" />
            <a href="/profile" className="text-primary hover:underline">
              Ustaw swój poziom w profilu, aby grupować zbyt łatwe słowa
            </a>
          </p>
        )}

        {tooEasy.length > 0 && (
          <TooEasyGroup
            items={draft.items}
            indexes={tooEasy}
            rejectedCount={tooEasyRejected}
            eligibleCount={tooEasyEligibleCount(draft)}
            disabled={saving}
            onRejectAll={() => {
              setDraft(rejectTooEasy);
            }}
            onUndo={() => {
              setDraft(undoTooEasy);
            }}
            renderItem={renderItem}
          />
        )}

        <ul className="space-y-3">{draft.items.map((_, index) => (inGroup.has(index) ? null : renderItem(index)))}</ul>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <label htmlFor={ids.tag} className="text-muted-foreground block text-sm font-medium">
          Tag lekcji
        </label>
        <Input
          id={ids.tag}
          list={ids.tagSuggestions}
          value={tagName}
          maxLength={MAX_TAG_CHARS}
          disabled={generating}
          onChange={(e) => {
            setTagName(e.target.value);
          }}
          placeholder="np. Lekcja 12 — podróże"
        />
        <datalist id={ids.tagSuggestions}>
          {tagNames.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>

      <div
        role="tablist"
        aria-label="Źródło lekcji"
        className="border-border bg-muted grid grid-cols-2 gap-1 rounded-lg border p-1 sm:inline-grid"
      >
        {SOURCES.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={ids.tab(tab)}
            ref={(element) => {
              tabRefs.current[tab] = element;
            }}
            aria-selected={source === tab}
            aria-controls={ids.panel(tab)}
            tabIndex={source === tab ? 0 : -1}
            disabled={generating}
            onClick={() => {
              setSource(tab);
            }}
            onKeyDown={(event) => {
              if (generating) {
                return;
              }
              const next = nextTabIndex(event.key, SOURCES.indexOf(source), SOURCES.length);
              const target = next === null ? undefined : SOURCES.at(next);
              if (target === undefined) {
                return;
              }
              event.preventDefault();
              setSource(target);
              tabRefs.current[target]?.focus();
            }}
            className={cn(
              "focus-visible:ring-ring/50 rounded-md px-6 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 disabled:opacity-50",
              source === tab
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            {SOURCE_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Both panels stay mounted, so each tab keeps its state when switching. */}
      <div
        role="tabpanel"
        id={ids.panel("text")}
        aria-labelledby={ids.tab("text")}
        hidden={source !== "text"}
        className="space-y-2"
      >
        <label htmlFor={ids.text} className="text-muted-foreground block text-sm font-medium">
          Tekst lekcji
        </label>
        <Textarea
          id={ids.text}
          value={text}
          disabled={generating}
          onChange={(e) => {
            setText(e.target.value);
          }}
          rows={10}
          placeholder="Wklej tekst lekcji po angielsku…"
        />
        <p className={cn("text-right text-xs", overLimit ? "text-destructive" : "text-muted-foreground")}>
          {words} / {maxWords} słów
        </p>
      </div>

      <div role="tabpanel" id={ids.panel("pdf")} aria-labelledby={ids.tab("pdf")} hidden={source !== "pdf"}>
        <PdfLessonInput disabled={generating} result={pdf} onText={onPdfText} />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          onClick={() => {
            void generate();
          }}
          disabled={!canGenerate}
        >
          <Sparkles className="size-4" />
          Generuj
        </Button>

        {generating && (
          <span className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
            <Spinner />
            Generuję… {elapsedSeconds} s
          </span>
        )}
      </div>

      {emptyNotices.length > 0 && (
        <div
          className="border-border bg-muted text-muted-foreground space-y-1 rounded-lg border px-3 py-2 text-sm"
          role="status"
        >
          {emptyNotices.map((line) => (
            <p key={line} className="flex items-center gap-2">
              <Info className="size-4 shrink-0" />
              {line}
            </p>
          ))}
        </div>
      )}

      {generateError && (
        <ErrorBox
          message={generateError.message}
          retryDisabled={!canGenerate}
          onRetry={
            generateError.retry
              ? () => {
                  void generate();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
