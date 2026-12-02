import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { Caption } from "../../graphics-common/Caption";
import { getNodeTraversalSingleLineSlot } from "../../presets/NodeTraversal/getNodeTraversalSingleLineSlot";
import { CAPTION_CUE } from "./NodeTraversal.constants";
import type { TraversalNodesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = Pick<TraversalNodesData, "frame" | "motion" | "textSlots">;

/**
 * Renders the animated caption beneath the traversal graph for
 * `TraversalNodes`.
 */
export function TraversalCaption({
  frame,
  motion,
  textSlots,
}: Readonly<Props>): ReactNode {
  const slot = getNodeTraversalSingleLineSlot(
    textSlots,
    "caption.aSelectedPathThroughAConnectedSystem",
  );
  return (
    <g opacity={motion.ramp(frame, CAPTION_CUE, motion.sheet)}>
      <Caption fit={getFitFromSlot(slot)}>{slot.text}</Caption>
    </g>
  );
}
