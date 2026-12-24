import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { DuplicateBox } from "./getDuplicateCardsFromProgress";
import type { DuplicateRoleLabel } from "./getDuplicateRoleLabelFromCard";

/** Kept free around the words. */
const MARGIN = 3;

/**
 * The box around the words of a role, as `LabelInRoom` paints them. Words that
 * a role passes over in a crossing are cut there, and only there. A label that
 * does not fit is refused where it is drawn, and here takes its whole room.
 */
export function getDuplicateRoleBoxFromLabel({
  label: { role: _role, ...label },
  type,
}: Readonly<{
  label: DuplicateRoleLabel;
  type: ResolvedTypeStyle;
}>): DuplicateBox {
  const { x, y, bottom } = label;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...label,
      role: type,
      item: "duplicate-review-stack",
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  if (!measured.ok) {
    return { x, y: y - 12, width: label.width, height: bottom - y + 12 };
  }
  const { above, below, numLines } = getLetterReachFromLayout(measured.value);
  const lineStep = measured.value.height / numLines;
  const top = y - above - MARGIN;
  const end = y + (numLines - 1) * lineStep + below + MARGIN;
  return {
    x: x - MARGIN,
    y: top,
    width: measured.value.width + 2 * MARGIN,
    height: end - top,
  };
}
