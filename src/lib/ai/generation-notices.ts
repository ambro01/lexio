import { skippedNotice } from "@/lib/ai/known-words";

export interface GenerationNoticesInput {
  /** Proposals left to review. */
  remaining: number;
  /** Proposals dropped as known words; missing means 0. */
  skippedKnown?: number;
  /** Malformed items dropped from the model's answer; missing means 0. */
  invalid?: number;
  /** Outcome of the known-words lookup; missing (an older server) means "ok". */
  knownLookup?: string;
}

/** Lines that tell the user the list is incomplete or may contain known words; empty when there is nothing to say. */
export function generationNotices({
  remaining,
  skippedKnown = 0,
  invalid = 0,
  knownLookup = "ok",
}: GenerationNoticesInput): string[] {
  const lines: string[] = [];
  const known = skippedNotice(skippedKnown, remaining);
  if (known) {
    lines.push(known);
  }
  if (invalid > 0) {
    lines.push(`Pominięto ${String(invalid)} niepoprawnych propozycji AI`);
  }
  if (knownLookup !== "ok" && remaining > 0) {
    lines.push("Nie udało się sprawdzić znanych słów — lista może zawierać słowa odrzucone wcześniej.");
  }
  return lines;
}
