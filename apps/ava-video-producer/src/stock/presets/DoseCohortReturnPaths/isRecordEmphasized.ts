import { matchLiteral } from "@avandar/utils";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { VisitState } from "./visitStateHelpers";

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
  const isBack =
    state === "recorded" && states.slice(0, visitIndex).includes("missed");
  return matchLiteral(emphasis, {
    "all-records": true,
    "unknown-records": state === "unknown",
    "missed-and-returned": state === "missed" || isBack,
  });
}
