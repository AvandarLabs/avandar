import type { Input } from "./ExpectationOverlayCheck.schema";

/** What came out of a case. */
export type CaseState = "match" | "mismatch" | "unobserved";

/** Compares both values letter by letter. No value is not a difference. */
export function getCaseState({
  expected,
  observed,
}: Readonly<Pick<Input["tests"][number], "expected" | "observed">>): CaseState {
  if (observed === null) {
    return "unobserved";
  }
  return expected === observed ? "match" : "mismatch";
}
