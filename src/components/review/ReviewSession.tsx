import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Check, Eye, Info, Play, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBox, Spinner, inputClass, optionClass, requestJson } from "@/components/collection/shared";
import { REVIEW_LIMIT_MAX } from "@/lib/review/requests";
import {
  REVIEW_LIMIT_STORAGE_KEY,
  applyMastered,
  applyRating,
  currentCard,
  dropCurrent,
  isFinished,
  isMasteredResponse,
  isRateResponse,
  isSessionResponse,
  parseLimit,
  progress,
  reveal,
  startSession,
  storedLimitOrDefault,
  summary,
  type SessionRating,
  type SessionState,
  type SessionSummary as SessionSummaryData,
} from "@/lib/review/session";
import { canRetry, cn } from "@/lib/utils";
import type { ReviewCard, Tag } from "@/types";

// The "Powtórka" island (S-06): the start screen, the session and the summary. The queue logic lives in
// session.ts; every rating is saved by the API right away, which does all FSRS work (ts-fsrs stays on the server).

interface Props {
  // null: the tag read failed (or there was no client); only tag mode reacts to it.
  tags: Tag[] | null;
}

export type ReviewMode = "general" | "tag";

type Screen = { kind: "start" } | { kind: "empty"; mode: ReviewMode } | { kind: "session"; session: SessionState };

type Action = { kind: "rate"; rating: SessionRating } | { kind: "mastered" };

export type ReviewBusy = Action["kind"];

const RATINGS: { rating: SessionRating; label: string; hint?: string }[] = [
  { rating: "again", label: "Nie pamiętam" },
  { rating: "hard", label: "Trudne", hint: "pamiętam, z trudem" },
  { rating: "good", label: "Łatwe" },
];

// The stored limit is read only in the browser; the server render and hydration use the default.
const subscribeNever = () => () => undefined;

function readStoredLimit(): number {
  try {
    return storedLimitOrDefault(window.localStorage.getItem(REVIEW_LIMIT_STORAGE_KEY));
  } catch {
    return storedLimitOrDefault(null);
  }
}

function storeLimit(limit: number): void {
  try {
    window.localStorage.setItem(REVIEW_LIMIT_STORAGE_KEY, String(limit));
  } catch {
    // Storage unavailable or full: the limit is simply not remembered.
  }
}

export default function ReviewSession({ tags }: Props) {
  const storedLimit = useSyncExternalStore(subscribeNever, readStoredLimit, () => storedLimitOrDefault(null));
  const [mode, setMode] = useState<ReviewMode>("general");
  const [tagId, setTagId] = useState(tags?.[0]?.id ?? "");
  const [limitInput, setLimitInput] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "start" });
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Action["kind"] | null>(null);
  const [failed, setFailed] = useState<{ message: string; status: number | null; action: Action } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mounted = useRef(true);
  // Guards a double tap before the disabled buttons re-render (the API also rejects a second rating with 409).
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const limitValue = limitInput ?? String(storedLimit);
  const limit = parseLimit(limitValue);
  const tagMode = mode === "tag";

  function backToStart() {
    setScreen({ kind: "start" });
    setFailed(null);
    setNotice(null);
  }

  async function start() {
    if (limit === null || (tagMode && tagId === "")) {
      return;
    }
    storeLimit(limit);
    setStartError(null);
    setNotice(null);
    setStarting(true);
    const payload = tagMode ? { tagId, limit } : { limit };
    const result = await requestJson("/api/review/session", "POST", payload, isSessionResponse);
    if (!mounted.current) {
      return;
    }
    setStarting(false);
    if (!result.ok) {
      setStartError(result.message);
      return;
    }
    const { cards } = result.data;
    setScreen(cards.length === 0 ? { kind: "empty", mode } : { kind: "session", session: startSession(cards) });
  }

  async function run(session: SessionState, action: Action) {
    const card = currentCard(session);
    if (!card || inFlight.current) {
      return;
    }
    setFailed(null);
    setNotice(null);
    inFlight.current = true;
    setBusy(action.kind);
    const result =
      action.kind === "rate"
        ? await requestJson("/api/review/rate", "POST", { flashcardId: card.id, rating: action.rating }, isRateResponse)
        : await requestJson(
            `/api/flashcards/${encodeURIComponent(card.id)}/mastered`,
            "PUT",
            { mastered: true },
            isMasteredResponse,
          );
    inFlight.current = false;
    if (!mounted.current) {
      return;
    }
    setBusy(null);
    if (result.ok) {
      const next = action.kind === "rate" ? applyRating(session, action.rating) : applyMastered(session);
      setScreen({ kind: "session", session: next });
      return;
    }
    if (result.status === 404) {
      // Deleted in another tab: skip it and carry on.
      setNotice(result.message);
      setScreen({ kind: "session", session: dropCurrent(session) });
      return;
    }
    if (result.status === 409 && action.kind === "rate") {
      // Rated in another tab or by an overlapping request: skip it and carry on, as for a deleted card.
      setNotice("Ta karta została już oceniona — pomijam ją.");
      setScreen({ kind: "session", session: dropCurrent(session) });
      return;
    }
    // Any other failure keeps the card on screen; retry is offered only when repeating can succeed (canRetry).
    setFailed({ message: result.message, status: result.status, action });
  }

  if (screen.kind === "start") {
    return (
      <StartForm
        tags={tags}
        mode={mode}
        tagId={tagId}
        limitValue={limitValue}
        limitValid={limit !== null}
        starting={starting}
        startError={startError}
        onModeChange={setMode}
        onTagChange={setTagId}
        onLimitChange={setLimitInput}
        onSubmit={() => {
          void start();
        }}
      />
    );
  }

  if (screen.kind === "empty") {
    return <EmptyQueue mode={screen.mode} onRestart={backToStart} />;
  }

  const { session } = screen;

  if (isFinished(session)) {
    return <SessionSummary result={summary(session)} notice={notice} onRestart={backToStart} />;
  }

  const card = currentCard(session);
  if (!card) {
    return null;
  }
  const { current, total } = progress(session);

  return (
    <SessionCard
      card={card}
      current={current}
      total={total}
      revealed={session.revealed}
      busy={busy}
      notice={notice}
      failed={failed && { message: failed.message, status: failed.status }}
      onReveal={() => {
        setScreen({ kind: "session", session: reveal(session) });
      }}
      onRate={(rating) => {
        void run(session, { kind: "rate", rating });
      }}
      onMastered={() => {
        void run(session, { kind: "mastered" });
      }}
      onRetry={() => {
        if (failed) {
          void run(session, failed.action);
        }
      }}
    />
  );
}

// The screens below only draw: no state beyond `useId`, no requests. ReviewSession routes between them, and
// /dev/review-states renders each one from fixed props.

interface StartFormProps {
  tags: Tag[] | null;
  mode: ReviewMode;
  tagId: string;
  limitValue: string;
  limitValid: boolean;
  starting: boolean;
  startError: string | null;
  onModeChange: (mode: ReviewMode) => void;
  onTagChange: (tagId: string) => void;
  onLimitChange: (value: string) => void;
  onSubmit: () => void;
}

/** The start screen: mode toggle, tag select (or its error / no-tags hint), session limit and "Zacznij". */
export function StartForm({
  tags,
  mode,
  tagId,
  limitValue,
  limitValid,
  starting,
  startError,
  onModeChange,
  onTagChange,
  onLimitChange,
  onSubmit,
}: StartFormProps) {
  const id = useId();
  const tagSelectId = `${id}-tag`;
  const limitId = `${id}-limit`;
  const limitErrorId = `${id}-limit-error`;
  const tagMode = mode === "tag";
  const canStart = limitValid && (!tagMode || tagId !== "") && !starting;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (canStart) {
          onSubmit();
        }
      }}
    >
      <fieldset className="space-y-2">
        <legend className="text-muted-foreground mb-2 block text-sm font-medium">Rodzaj powtórki</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(
            [
              ["general", "Ogólna"],
              ["tag", "Według tagu"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant={mode === value ? "default" : "outline"}
              aria-pressed={mode === value}
              disabled={starting}
              onClick={() => {
                onModeChange(value);
              }}
              className="w-full"
            >
              {label}
            </Button>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">
          {tagMode
            ? "Wszystkie karty wybranego tagu, także opanowane."
            : "Karty do powtórki i nowe karty z całej kolekcji, bez opanowanych."}
        </p>
      </fieldset>

      {tagMode &&
        (tags === null ? (
          <ErrorBox
            message="Nie udało się wczytać tagów."
            onRetry={() => {
              window.location.reload();
            }}
          />
        ) : (
          <div className="space-y-2">
            <label htmlFor={tagSelectId} className="text-muted-foreground block text-sm font-medium">
              Tag
            </label>
            <select
              id={tagSelectId}
              value={tagId}
              disabled={tags.length === 0 || starting}
              onChange={(e) => {
                onTagChange(e.target.value);
              }}
              className={inputClass}
            >
              {tags.length === 0 && (
                <option value="" className={optionClass}>
                  brak tagów
                </option>
              )}
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id} className={optionClass}>
                  {tag.name}
                </option>
              ))}
            </select>
            {tags.length === 0 && (
              <p className="text-muted-foreground text-xs">Nie masz jeszcze tagów. Dodaj je w Kolekcji.</p>
            )}
          </div>
        ))}

      <div className="space-y-2">
        <label htmlFor={limitId} className="text-muted-foreground block text-sm font-medium">
          Liczba kart (1–{REVIEW_LIMIT_MAX})
        </label>
        <input
          id={limitId}
          type="number"
          inputMode="numeric"
          min={1}
          max={REVIEW_LIMIT_MAX}
          step={1}
          value={limitValue}
          disabled={starting}
          onChange={(e) => {
            onLimitChange(e.target.value);
          }}
          aria-invalid={!limitValid}
          aria-describedby={limitValid ? undefined : limitErrorId}
          className={cn(inputClass, "sm:w-32")}
        />
        {!limitValid && (
          <p id={limitErrorId} className="text-destructive text-xs">
            Podaj liczbę całkowitą od 1 do {REVIEW_LIMIT_MAX}.
          </p>
        )}
      </div>

      <Button type="submit" disabled={!canStart} className="w-full sm:w-auto">
        {starting ? <Spinner /> : <Play className="size-4" />}
        Zacznij
      </Button>

      {startError && <ErrorBox message={startError} />}
    </form>
  );
}

/** No card to review: the copy depends on the mode the session was started in. */
export function EmptyQueue({ mode, onRestart }: { mode: ReviewMode; onRestart: () => void }) {
  return (
    <div className="space-y-4" role="status">
      <p className="text-foreground flex items-center gap-2 text-lg font-semibold">
        <Info className="text-primary size-5 shrink-0" />
        Brak kart do powtórki
      </p>
      <p className="text-muted-foreground text-sm">
        {mode === "tag"
          ? "Ten tag nie ma jeszcze żadnych kart."
          : "Teraz nie ma kart do powtórki ani nowych kart. Wróć później albo dodaj nowe słowa."}
      </p>
      <Button type="button" variant="outline" onClick={onRestart} className="w-full sm:w-auto">
        <RotateCcw className="size-4" />
        Zacznij od nowa
      </Button>
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
      <Info className="text-primary size-4 shrink-0" aria-hidden="true" />
      {text}
    </p>
  );
}

/** The end of a session: counts, an optional skip notice, restart and a link back to the dashboard. */
export function SessionSummary({
  result,
  notice,
  onRestart,
}: {
  result: SessionSummaryData;
  notice: string | null;
  onRestart: () => void;
}) {
  return (
    <div className="space-y-4">
      <p className="text-foreground flex items-center gap-2 text-lg font-semibold" role="status">
        <Check className="text-success size-5" />
        Koniec powtórki
      </p>
      {notice && <Notice text={notice} />}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:max-w-xs">
        <dt className="text-muted-foreground">Powtórzone karty</dt>
        <dd className="text-foreground text-right font-semibold">{result.reviewed}</dd>
        <dt className="text-muted-foreground">Nie pamiętam</dt>
        <dd className="text-foreground text-right">{result.again}</dd>
        <dt className="text-muted-foreground">Trudne</dt>
        <dd className="text-foreground text-right">{result.hard}</dd>
        <dt className="text-muted-foreground">Łatwe</dt>
        <dd className="text-foreground text-right">{result.good}</dd>
        <dt className="text-muted-foreground">Opanowane</dt>
        <dd className="text-foreground text-right">{result.mastered}</dd>
      </dl>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button type="button" onClick={onRestart} className="w-full sm:w-auto">
          <RotateCcw className="size-4" />
          Zacznij od nowa
        </Button>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href="/dashboard">Dashboard</a>
        </Button>
      </div>
    </div>
  );
}

interface SessionCardProps {
  card: ReviewCard;
  current: number;
  total: number;
  revealed: boolean;
  busy: ReviewBusy | null;
  notice: string | null;
  failed: { message: string; status: number | null } | null;
  onReveal: () => void;
  onRate: (rating: SessionRating) => void;
  onMastered: () => void;
  /** Shown only when the failure can succeed when repeated (`canRetry`). */
  onRetry?: () => void;
}

/** One flashcard of the session: word, answer after "Pokaż", ratings, "Opanowane" and a failed save. */
export function SessionCard({
  card,
  current,
  total,
  revealed,
  busy,
  notice,
  failed,
  onReveal,
  onRate,
  onMastered,
  onRetry,
}: SessionCardProps) {
  const meanings = card.additionalMeanings.filter((meaning) => meaning.trim() !== "");
  const locked = busy !== null;

  return (
    <div className="space-y-5">
      <p className="text-muted-foreground text-sm" role="status">
        Karta {current} / {total}
      </p>

      {notice && <Notice text={notice} />}

      <div className="border-border bg-muted space-y-3 rounded-xl border p-5 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-foreground text-3xl font-bold break-words">{card.word}</span>
          {card.cefr && <Badge variant="secondary">{card.cefr}</Badge>}
          {card.isNew && <Badge variant="outline">nowa</Badge>}
        </div>

        {revealed && (
          <div className="space-y-1 text-sm">
            <p className="text-foreground text-lg">{card.translation}</p>
            {meanings.length > 0 && <p className="text-muted-foreground">Inne znaczenia: {meanings.join(", ")}</p>}
            {card.exampleSentence.trim() !== "" && (
              <p className="text-muted-foreground italic">{card.exampleSentence}</p>
            )}
          </div>
        )}
      </div>

      {revealed ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {RATINGS.map(({ rating, label, hint }) => (
            <Button
              key={rating}
              type="button"
              variant="outline"
              disabled={locked}
              onClick={() => {
                onRate(rating);
              }}
              className="h-auto min-h-11 w-full flex-col gap-0 py-2"
            >
              <span>{label}</span>
              {hint && <span className="text-muted-foreground text-xs font-normal">{hint}</span>}
            </Button>
          ))}
        </div>
      ) : (
        <Button type="button" disabled={locked} onClick={onReveal} className="min-h-11 w-full">
          <Eye className="size-4" />
          Pokaż
        </Button>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {card.mastered ? (
          // Tag sessions include mastered cards; marking one again would only inflate the summary.
          <span className="text-success flex items-center gap-2 text-sm">
            <Check className="size-4" />
            Opanowana
          </span>
        ) : (
          <Button type="button" variant="outline" disabled={locked} onClick={onMastered} className="w-full sm:w-auto">
            {busy === "mastered" ? <Spinner /> : <Check className="size-4" />}
            Opanowane
          </Button>
        )}
        {busy === "rate" && (
          <span className="text-muted-foreground flex items-center gap-2 text-sm">
            <Spinner />
            Zapisuję ocenę…
          </span>
        )}
      </div>

      {failed && (
        <ErrorBox
          message={failed.message}
          retryDisabled={locked}
          onRetry={onRetry && canRetry(failed.status) ? onRetry : undefined}
        />
      )}
    </div>
  );
}
