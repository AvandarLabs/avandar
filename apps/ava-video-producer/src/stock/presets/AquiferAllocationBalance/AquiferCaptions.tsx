import { AquiferCheckedLabel } from "./AquiferCheckedLabel";
import type { ReactNode } from "react";

const CAPTION_SLOT_IDS = [
  "boundary.label",
  "boundary.periodLabel",
  "boundary.scopeLabel",
  "decision.actorLabel",
  "decision.actionLabel",
  "copy.unit",
  "copy.disclaimer",
] as const;

/**
 * Boundary and period copy delimit the diagram without asserting safe yield.
 */
export function AquiferCaptions(): ReactNode {
  return (
    <g>
      {CAPTION_SLOT_IDS.map((slotId) => {
        return <AquiferCheckedLabel key={slotId} slotId={slotId} />;
      })}
    </g>
  );
}
