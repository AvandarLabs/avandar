import { ChosenServiceAccessCheckedLabel } from "../ChosenServiceAccessCheckedLabel";
import type { ReactNode } from "react";

/** Displays the authored caption below the access scene. */
export function ServiceAccessCaption(): ReactNode {
  return <ChosenServiceAccessCheckedLabel slotId="scenarioCaption" />;
}
