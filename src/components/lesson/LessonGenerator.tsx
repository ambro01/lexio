import { useEffect, useRef, useState } from "react";
import { Info, Save, Sparkles, Trash2 } from "lucide-react";
import { ErrorBox, Spinner, requestJson } from "@/components/collection/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useReviewDraft } from "@/components/hooks/useReviewDraft";
import PdfLessonInput, { type PdfText } from "@/components/lesson/PdfLessonInput";
import ProposalReviewItem from "@/components/lesson/ProposalReviewItem";
import TooEasyGroup from "@/components/lesson/TooEasyGroup";
import { skippedNotice as knownWordsNotice } from "@/lib/ai/known-words";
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
import type { AcceptSetResult, CefrLevel, ReviewProposal } from "@/types";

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

const primaryClass = "rounded-lg bg-purple-600 px-4 py-2 font-medium text-white transition-colors hover:bg-purple-500";
const outlineClass = "border-white/20 bg-white/10 text-white hover:bg-white/20";

/** A failed request: its message, and whether repeating it can help (`canRetry`). */
interface RequestError {
  message: string;
  retry: boolean;
}

interface GenerationResponse {
  proposals: ReviewProposal[];
  /** `skippedKnown`: proposals dropped as known words; absent means 0. */
  meta: { model: string; skippedKnown?: number };
}

function isGenerationResponse(body: unknown): body is GenerationResponse {
  return (
    isRecord(body) &&
    Array.isArray(body.proposals) &&
    isRecord(body.meta) &&
    typeof body.meta.model === "string" &&
    (body.meta.skippedKnown === undefined || typeof body.meta.skippedKnown === "number")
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
  const [notice, setNotice] = useState<string | null>(null);
  // Transient: shown above the draft review, not stored with the draft and not restored on reload.
  const [skippedNotice, setSkippedNotice] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<RequestError | null>(null);
  const mounted = useRef(true);
  const tabRefs = useRef<Partial<Record<Source, HTMLButtonElement | null>>>({});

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
    setNotice(null);
    setSkippedNotice(null);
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
    const skipped = result.data.meta.skippedKnown ?? 0;
    const remaining = result.data.proposals.length;
    if (remaining === 0) {
      setNotice(knownWordsNotice(skipped, remaining) ?? NO_PROPOSALS);
      return;
    }
    setSkippedNotice(knownWordsNotice(skipped, remaining));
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
    setSkippedNotice(null);
    setStage({ name: "done", result: result.data, tagName: current.tagName });
  }

  function discard() {
    if (window.confirm("Odrzucić szkic? Propozycje z tej lekcji zostaną utracone i nic nie zostanie zapisane.")) {
      setAcceptError(null);
      setSkippedNotice(null);
      clearDraft();
    }
  }

  function startNewLesson() {
    setTagName("");
    setText("");
    setPdf(null);
    setGenerateError(null);
    setNotice(null);
    setSkippedNotice(null);
    setStage({ name: "idle" });
  }

  if (!ready) {
    return (
      <p className="flex items-center gap-2 text-sm text-blue-100/70" role="status">
        <Spinner />
        Ładowanie…
      </p>
    );
  }

  if (stage.name === "done") {
    const { created, merged, rejected } = stage.result;
    return (
      <div className="space-y-4">
        <p className="text-lg font-semibold text-white">Zapisano lekcję „{stage.tagName}”.</p>
        <p className="text-sm text-blue-100/80">
          Nowe fiszki: {created} · Dodano tag do istniejących: {merged} · Odrzucone: {rejected}
        </p>
        <Button type="button" onClick={startNewLesson} className={primaryClass}>
          <Sparkles className="size-4" />
          Nowa lekcja
        </Button>
      </div>
    );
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
        <div className="sticky top-0 z-10 -mx-4 space-y-3 border-b border-white/10 bg-slate-900/80 px-4 py-3 backdrop-blur-md sm:mx-0 sm:rounded-xl sm:border">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-blue-100/80">
              Tag: <span className="font-semibold text-white">{draft.tagName}</span>
            </p>
            <p className="text-xs text-blue-100/60">
              Do zapisania: {toSave} · Odrzucone: {rejected}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={saving || !acceptable}
              onClick={() => {
                void accept(draft);
              }}
              className={cn(primaryClass, "flex-1 sm:flex-none")}
            >
              {saving ? <Spinner /> : <Save className="size-4" />}
              Akceptuj zestaw ({toSave})
            </Button>
            <Button type="button" variant="outline" disabled={saving} onClick={discard} className={outlineClass}>
              <Trash2 className="size-4" />
              Odrzuć szkic
            </Button>
          </div>
          {!acceptable && <p className="text-xs text-red-300">Popraw zaznaczone propozycje, aby zapisać zestaw.</p>}
        </div>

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

        {skippedNotice && (
          <p className="flex items-center gap-2 text-sm text-blue-100/70" role="status">
            <Info className="size-4 shrink-0" />
            {skippedNotice}
          </p>
        )}

        {draft.level === null && (
          <p className="flex items-center gap-2 text-sm text-blue-100/70">
            <Info className="size-4 shrink-0" />
            <a href="/profile" className="text-purple-300 hover:underline">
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
        <label htmlFor="lesson-tag" className="block text-sm font-medium text-blue-100/80">
          Tag lekcji
        </label>
        <Input
          id="lesson-tag"
          list="lesson-tag-suggestions"
          value={tagName}
          maxLength={MAX_TAG_CHARS}
          disabled={generating}
          onChange={(e) => {
            setTagName(e.target.value);
          }}
          placeholder="np. Lekcja 12 — podróże"
        />
        <datalist id="lesson-tag-suggestions">
          {tagNames.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>

      <div
        role="tablist"
        aria-label="Źródło lekcji"
        className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-white/5 p-1 sm:inline-grid"
      >
        {SOURCES.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`lesson-tab-${tab}`}
            ref={(element) => {
              tabRefs.current[tab] = element;
            }}
            aria-selected={source === tab}
            aria-controls={`lesson-panel-${tab}`}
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
              source === tab ? "bg-purple-600 text-white" : "text-blue-100/70 hover:bg-white/10 hover:text-white",
            )}
          >
            {SOURCE_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Both panels stay mounted, so each tab keeps its state when switching. */}
      <div
        role="tabpanel"
        id="lesson-panel-text"
        aria-labelledby="lesson-tab-text"
        hidden={source !== "text"}
        className="space-y-2"
      >
        <label htmlFor="lesson-text" className="block text-sm font-medium text-blue-100/80">
          Tekst lekcji
        </label>
        <Textarea
          id="lesson-text"
          value={text}
          disabled={generating}
          onChange={(e) => {
            setText(e.target.value);
          }}
          rows={10}
          placeholder="Wklej tekst lekcji po angielsku…"
        />
        <p className={cn("text-right text-xs", overLimit ? "text-red-300" : "text-blue-100/60")}>
          {words} / {maxWords} słów
        </p>
      </div>

      <div role="tabpanel" id="lesson-panel-pdf" aria-labelledby="lesson-tab-pdf" hidden={source !== "pdf"}>
        <PdfLessonInput disabled={generating} result={pdf} onText={onPdfText} />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          onClick={() => {
            void generate();
          }}
          disabled={!canGenerate}
          className={primaryClass}
        >
          <Sparkles className="size-4" />
          Generuj
        </Button>

        {generating && (
          <span className="flex items-center gap-2 text-sm text-blue-100/80" role="status">
            <Spinner />
            Generuję… {elapsedSeconds} s
          </span>
        )}
      </div>

      {notice && (
        <p className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-blue-100/80">
          <Info className="size-4 shrink-0" />
          {notice}
        </p>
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
