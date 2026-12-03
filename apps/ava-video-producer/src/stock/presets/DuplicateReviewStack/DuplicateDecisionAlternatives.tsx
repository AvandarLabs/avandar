import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { ALTERNATIVES_LABEL_Y } from "./DuplicateReviewTextGeometry";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  text: string;
  x: number;
};

/**
 * Renders the offset-stack alternatives heading for `DuplicateDecisionLabels`.
 */
export function DuplicateDecisionAlternatives({
  groupIndex,
  text,
  x,
}: Readonly<Props>): ReactNode {
  const alternativesSlot = useStockWrappedTextSlot(
    `groups.${groupIndex}.alternatives`,
  );
  return (
    <FitText
      slotContext={alternativesSlot}
      text={text}
      x={x}
      y={ALTERNATIVES_LABEL_Y}
      width={416}
      fontSize={12}
      maxLines={1}
      breakLongWords
      normalizeWhitespace
    />
  );
}
