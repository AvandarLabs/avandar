import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useWorkspaceCapacityTextSlot } from "./useWorkspaceCapacityTextSlot";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  isExpanded: boolean;
};

/**
 * Renders the top framing labels, active allowance, choice caption, retained
 * heading, and footer disclaimer for `WorkspaceCapacityExtension`.
 */
export function WorkspaceCapacityHeadings({
  input,
  frame,
  isExpanded,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const allowance = isExpanded
    ? input.allowances.expandedAllowance
    : input.allowances.currentAllowance;
  const allowanceSlot = useWorkspaceCapacityTextSlot(
    isExpanded ? "allowances.expandedAllowance" : "allowances.currentAllowance",
  );
  const topSlots = [
    useWorkspaceCapacityTextSlot("copy.workspace"),
    useWorkspaceCapacityTextSlot("copy.capacity"),
    allowanceSlot,
    useWorkspaceCapacityTextSlot("copy.retained"),
    useWorkspaceCapacityTextSlot("copy.example"),
  ];
  const choiceSlot = useWorkspaceCapacityTextSlot("choice.label");
  return (
    <>
      <LabelSlots
        labels={[
          [input.copy.workspace, 60, 45, 840, 18, 2],
          [input.copy.capacity, 60, 95, 430, 12, 3],
          [`${allowance.label}: ${allowance.limit}`, 520, 95, 380, 12, 3],
          [input.copy.retained, 80, 191, 800, 14, 1],
          [input.copy.example, 60, 577, 840, 14, 1],
        ]}
        slotContexts={topSlots}
      />
      <g opacity={motion.ramp(frame, 51, motion.scale(29))}>
        <LabelSlots
          labels={[[input.choice.label, 60, 158, 840, 16, 1]]}
          slotContexts={[choiceSlot]}
        />
      </g>
    </>
  );
}
