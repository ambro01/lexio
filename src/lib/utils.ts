import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** True for plain JSON-like objects (not null, not arrays). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether a failed request can succeed when repeated: a network failure (null status), 500, 502 or 504. */
export function canRetry(status: number | null): boolean {
  return status === null || status === 500 || status === 502 || status === 504;
}
