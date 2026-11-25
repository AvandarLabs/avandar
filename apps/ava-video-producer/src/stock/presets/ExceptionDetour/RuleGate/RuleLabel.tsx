import { DetourCheckedLabel } from "../DetourCheckedLabel";
import type { ReactNode } from "react";

/** Fits the authored normal-rule heading above the route for `RuleGate`. */
export function RuleLabel(): ReactNode {
  return <DetourCheckedLabel slotId="rule.label" />;
}
