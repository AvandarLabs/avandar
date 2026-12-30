import { cacheByOwnerAndContent } from "../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getTextLinesFromLayout } from "../FitText/wrapTextToLines";
import { getLastBaselineRise } from "./getLastBaselineRise";
import { getLastLineDepthFromLayout } from "./getLastLineDepthFromLayout";
import { getRoomyLabelSlot } from "./getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "./getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "./getTypeStyleWithRoom";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { LabelRoom } from "./getRoomyLabelSlot";

const isFitting = cacheByOwnerAndContent(
  (
    role: ResolvedTypeStyle,
    { room, item }: Readonly<{ room: LabelRoom; item: string }>,
  ): boolean => {
    const { bottom } = room;
    const slot = getSlotWithRoomForSpacing({
      bottom,
      slot: getRoomyLabelSlot({ ...room, role, item }),
    });
    const measured = getTextFitInsideOwnBounds({
      ...slot,
      role: getTypeStyleWithRoom({ slot, bottom }),
    });
    if (!measured.ok) {
      return false;
    }
    const { value } = measured;
    const lowest =
      room.y + getLastBaselineRise(value) + getLastLineDepthFromLayout(value);
    const words = room.text.trim().split(/\s+/u).join(" ");
    return (
      lowest <= bottom && getTextLinesFromLayout(value).join(" ") === words
    );
  },
);

/**
 * Whether a label keeps its words whole and ends above its room's bottom when
 * `LabelInRoom` paints it, which moves letters closer where there is no room
 * for the theme's spacing.
 */
export function isLabelRoomFitting({
  role,
  ...input
}: Readonly<{
  room: LabelRoom;
  role: ResolvedTypeStyle;
  /** The preset the label belongs to. */
  item: string;
}>): boolean {
  return isFitting(role, input);
}
