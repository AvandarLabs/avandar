import type { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ComponentProps } from "react";

/**
 * Gives SupportRequestCopy and SupportWords the outline and text fit box at
 * each bubble's authored left edge.
 */
export function createSupportBubbleBox({
  left,
  radius,
}: Readonly<{ left: number; radius: number }>): TextFitContainer {
  return { left, top: 55, width: 390, height: 126, radius, stroke: 0.5 };
}

/** Positions the label inside the same request or response bubble. */
export function createSupportBubbleLabelProps({
  text,
  container,
  fieldPath,
}: Readonly<{
  text: string;
  container: TextFitContainer;
  fieldPath: readonly string[];
}>): ComponentProps<typeof LabelSlots> {
  return {
    fits: [{ slotId: fieldPath.join("."), fieldPath, container }],
    labels: [
      [
        text,
        container.left + 20,
        container.top + 31,
        container.width - 40,
        18,
        4,
      ],
    ],
  };
}
