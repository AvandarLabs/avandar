import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The least free height between two captions. */
const GAP = 8;
/** How far letters reach over their baseline, in type sizes. */
const ASCENT = 0.95;

type Caption = LabelRoom & { x: number; type: RoomyType };

/** Where a caption ends when its lines keep the theme's distance. */
function _getFootFromCaption({
  caption: { type, y, bottom, ...caption },
  role,
}: Readonly<{ caption: Caption; role: ResolvedTypeStyle }>): number {
  const top = y + type.drop;
  const slot = getRoomyLabelSlot({
    ...caption,
    y: top,
    bottom,
    fontSize: type.fontSize,
    role,
    item: "caption-column",
    fit: { slotId: "caption", fieldPath: [] },
  });
  const measured = getTextFitInsideOwnBounds(
    getSlotWithRoomForSpacing({ slot, bottom }),
  );
  return measured.ok
    ? top +
        getLastBaselineRise(measured.value) +
        getLastLineDepthFromLayout(measured.value)
    : bottom;
}

/**
 * Moves the captions of a column up under each other. Each one brings the
 * lowest place it may have, where it is clear of the longest caption over it.
 * After a short one it follows at once.
 */
export function useCaptionColumn<Item extends Caption>(
  captions: readonly Item[],
): Item[] {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return captions.reduce<Item[]>((column, caption) => {
    const above = column.at(-1);
    if (!above) {
      return [caption];
    }
    const { fontSize, drop } = caption.type;
    const nextY =
      _getFootFromCaption({ caption: above, role }) +
      GAP +
      ASCENT * fontSize -
      drop;
    return [...column, { ...caption, y: Math.min(caption.y, nextY) }];
  }, []);
}
