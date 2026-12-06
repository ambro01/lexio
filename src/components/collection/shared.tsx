// Request helper, type guards and small UI pieces shared by the "Kolekcja" island (same patterns as AddWord).
import { CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isRecord } from "@/lib/utils";
import type { Flashcard, FlashcardPage, Tag } from "@/types";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number | null; message: string };

const NETWORK_ERROR = "Nie udało się połączyć z serwerem. Spróbuj ponownie.";

// Same roles and focus ring as `Input` (src/components/ui/input.tsx), for native <select>/<input> in islands.
export const inputClass =
  "w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-sm text-foreground shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40";
// A native <option> does not inherit the dark background, so it gets popover roles explicitly.
export const optionClass = "bg-popover text-popover-foreground";
// Legacy: kept only because ReviewSession still passes it to `Button`; buttons take their look from variants.
// Remove when /review gets its own UI-contract change.
export const actionClass = "";

/**
 * Calls a JSON endpoint. A `204 No Content` answer is read as the body `null`. Errors carry the server's Polish
 * `message` when there is one, and the HTTP status (null for a network failure).
 */
export async function requestJson<T>(
  url: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  payload: unknown,
  isValid: (body: unknown) => body is T,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      ...(payload === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
    });
  } catch {
    return { ok: false, status: null, message: NETWORK_ERROR };
  }

  const serverError = `Błąd serwera (HTTP ${String(response.status)}). Spróbuj ponownie.`;
  let body: unknown = null;
  if (response.status !== 204) {
    try {
      body = await response.json();
    } catch {
      return { ok: false, status: response.status, message: serverError };
    }
  }

  if (response.ok && isValid(body)) {
    return { ok: true, data: body };
  }
  if (isRecord(body) && typeof body.message === "string") {
    return { ok: false, status: response.status, message: body.message };
  }
  return { ok: false, status: response.status, message: serverError };
}

export function isNoContent(body: unknown): body is null {
  return body === null;
}

export function isTag(body: unknown): body is Tag {
  return isRecord(body) && typeof body.id === "string" && typeof body.name === "string";
}

export function isFlashcard(body: unknown): body is Flashcard {
  return (
    isRecord(body) &&
    typeof body.id === "string" &&
    typeof body.word === "string" &&
    typeof body.translation === "string" &&
    Array.isArray(body.additionalMeanings) &&
    typeof body.exampleSentence === "string" &&
    (body.cefr === null || typeof body.cefr === "string") &&
    Array.isArray(body.tags) &&
    body.tags.every(isTag) &&
    typeof body.mastered === "boolean"
  );
}

export function isFlashcardPage(body: unknown): body is FlashcardPage {
  return (
    isRecord(body) && typeof body.hasMore === "boolean" && Array.isArray(body.cards) && body.cards.every(isFlashcard)
  );
}

export function Spinner() {
  return <span className="size-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />;
}

export function ErrorBox({
  message,
  onRetry,
  retryDisabled,
}: {
  message: string;
  onRetry?: () => void;
  retryDisabled?: boolean;
}) {
  return (
    <div
      className="border-destructive/50 bg-destructive/10 text-destructive flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm"
      role="alert"
    >
      <CircleAlert className="size-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry} disabled={retryDisabled}>
          <RotateCcw className="size-4" />
          Spróbuj ponownie
        </Button>
      )}
    </div>
  );
}
