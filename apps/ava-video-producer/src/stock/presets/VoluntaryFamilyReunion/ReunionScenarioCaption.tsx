import { ReunionCheckedLabel } from "./ReunionCheckedLabel";
import type { ReactNode } from "react";

/** Renders the reunion scenario caption in authored paint order. */
export function ReunionScenarioCaption(): ReactNode {
  return <ReunionCheckedLabel slotId="scenarioCaption" />;
}
