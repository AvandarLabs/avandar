import type { Input } from "./ContactWindowOverlap.schema";

type Intersection =
  | { state: "unknown" }
  | { state: "none" }
  | { state: "overlap"; start: number; end: number };

/** Classifies the interval and returns the endpoints of a positive overlap. */
export function getPresenceWindowIntersection(
  record: Readonly<Input["records"][number]>,
  window: Readonly<Input["investigationWindow"]>,
): Intersection {
  if (record.start === null || record.end === null) {
    return { state: "unknown" };
  }
  const start = Math.max(record.start, window.start);
  const end = Math.min(record.end, window.end);
  return start < end ? { state: "overlap", start, end } : { state: "none" };
}
