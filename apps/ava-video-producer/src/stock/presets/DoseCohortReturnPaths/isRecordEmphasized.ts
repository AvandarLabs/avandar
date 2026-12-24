import type { Input } from "./DoseCohortReturnPaths.schema";
import type { VisitState } from "./getVisitStates";

/** Whether a record takes the accent in the mode an input asks for. */
export function isRecordEmphasized({
  emphasis,
  states,
  visitIndex,
}: Readonly<{
  emphasis: Input["emphasis"];
  states: readonly VisitState[];
  visitIndex: number;
}>): boolean {
  const state = states[visitIndex];
  if (emphasis === "all-records") {
    return true;
  }
  if (emphasis === "unknown-records") {
    return state === "unknown";
  }
  const isBack =
    state === "recorded" && states.slice(0, visitIndex).includes("missed");
  return state === "missed" || isBack;
}
