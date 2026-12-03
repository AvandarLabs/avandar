import { BatteryCheckedLabel } from "../BatteryCheckedLabel";
import type { ReactNode } from "react";

/** Displays the operator and dispatch decision beside the button. */
export function DispatchDecisionLabels(): ReactNode {
  return (
    <>
      <BatteryCheckedLabel slotId="decision.actorLabel" />
      <BatteryCheckedLabel slotId="decision.actionLabel" />
    </>
  );
}
