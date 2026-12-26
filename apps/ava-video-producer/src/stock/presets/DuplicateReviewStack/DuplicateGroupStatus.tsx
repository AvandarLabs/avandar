import { DuplicateDecisionLabel } from "./DuplicateDecisionLabel/DuplicateDecisionLabel";
import type { DuplicateGroupPlace } from "./getDuplicateCardsFromProgress";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  review: DuplicateReview;
  /** Where the group's cards start from. */
  place: DuplicateGroupPlace;
};

/** Over the first card of a column. */
const OVER_CARDS = { x: 0, y: -22 };
/** On the line of the group's name, where no card of a row ever comes. */
const BESIDE_NAME = { x: 450, y: -50 };

/**
 * Says in a group's heading that one of its records is retained, or that it is
 * still open. In the pair view every resolved card has its own role instead.
 */
export function DuplicateGroupStatus({
  groupIndex,
  review: { input, decided, accent },
  place,
}: Readonly<Props>): ReactNode {
  const isOpen = input.groups[groupIndex].retainedId === null;
  const isColumn = input.finalView === "offset-stack";
  const { x, y } = isColumn ? OVER_CARDS : BESIDE_NAME;
  const status = isOpen ? "unresolved" : "retained";
  return isOpen || isColumn ? (
    <DuplicateDecisionLabel
      slotId={`groups.${groupIndex}.decision.${status}`}
      status={status}
      labels={input.labels}
      x={place.x + x}
      y={place.y + y}
      opacity={decided}
      color={isOpen ? undefined : accent}
    />
  ) : undefined;
}
