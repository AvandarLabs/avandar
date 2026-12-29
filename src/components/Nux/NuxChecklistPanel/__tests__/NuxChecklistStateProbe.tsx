import { NuxStateManager } from "@/components/Nux/NuxStateManager/NuxStateManager";
import type { ReactNode } from "react";

/** Renders live Nux state fields for checklist panel tests. */
export function NuxChecklistStateProbe(): ReactNode {
  const state = NuxStateManager.useState();
  return (
    <>
      <div data-testid="nux-active-key">{state.activeMilestoneKey ?? ""}</div>
      <div data-testid="nux-completed">
        {state.completedMilestones.join(",")}
      </div>
      <div data-testid="nux-panel-expanded">
        {String(state.isPanelExpanded)}
      </div>
    </>
  );
}
