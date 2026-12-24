import { DuplicateDecisionLabel } from "./DuplicateDecisionLabel";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  review: DuplicateReview;
  x: number;
  y: number;
};

/**
 * Says over a group's cards that one of them is retained, or that the group is
 * still open. In the pair view every resolved card has its own role instead.
 */
export function DuplicateGroupStatus({
  groupIndex,
  review: { input, decided, accent },
  x,
  y,
}: Readonly<Props>): ReactNode {
  const isOpen = input.groups[groupIndex].retainedId === null;
  const status = isOpen ? "unresolved" : "retained";
  return isOpen || input.finalView === "offset-stack" ? (
    <DuplicateDecisionLabel
      slotId={`groups.${groupIndex}.decision.${status}`}
      status={status}
      labels={input.labels}
      x={x}
      y={y}
      opacity={decided}
      color={isOpen ? undefined : accent}
    />
  ) : undefined;
}
