/** Dashboard queue block: the general review queue size, as the page shows it. */
export interface QueueSummary {
  count: number;
  /** The shown number; `"100+"` once the queue reaches the read limit. */
  label: string;
  empty: boolean;
}

/** The queue as the dashboard view receives it: a summary, or an error when the read failed. */
export type DashboardQueue = ({ status: "ok" } & QueueSummary) | { status: "error" };

/** The dashboard reads at most this many cards, so a full read means "this many or more". */
export const QUEUE_CAP = 100;

const pluralRules = new Intl.PluralRules("pl");

/** The Polish form of "słowo" that goes with `count`: 1 słowo, 3 słowa, 12 słów. */
export function wordForm(count: number): string {
  const rule = pluralRules.select(count);
  return rule === "one" ? "słowo" : rule === "few" ? "słowa" : "słów";
}

export function queueSummary(length: number, cap = QUEUE_CAP): QueueSummary {
  return {
    count: length,
    label: length >= cap ? `${cap}+` : String(length),
    empty: length === 0,
  };
}
