import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { CARD } from "../draftLayoutHelpers";
import { CARD_TEXT_WIDTH } from "../useDraftType";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { CardRoom } from "../draftLayoutHelpers";

/** Half the height of a capital, as a share of the size of the type. */
const HALF_CAPITAL = 0.36;
/** What stays free between the role and the label. */
const GAP = 4;

/** The words as they are painted in their room. */
function _getLayout({
  room,
  style,
}: Readonly<{ room: CardRoom; style: ResolvedTypeStyle }>):
  | StockTextLayout
  | undefined {
  const { bottom } = room;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...room,
      x: 0,
      width: CARD_TEXT_WIDTH,
      role: style,
      item: "utterance-to-model-draft",
      fit: { slotId: "middle-room", fieldPath: [] },
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  return measured.ok ? measured.value : undefined;
}

/**
 * The room of a label whose lines stand around the middle of its card, or as
 * close to it as the role over them lets them.
 */
export function getMiddleRoom({
  role,
  label,
  style,
}: Readonly<{
  role: CardRoom;
  label: CardRoom;
  style: ResolvedTypeStyle;
}>): CardRoom {
  const words = _getLayout({ room: label, style });
  const name = _getLayout({ room: role, style });
  if (!words || !name) {
    return label;
  }
  const roleBottom =
    role.y + getLastBaselineRise(name) + getLastLineDepthFromLayout(name);
  const middle =
    CARD.height / 2 +
    HALF_CAPITAL * label.fontSize -
    getLastBaselineRise(words) / 2;
  const highest = roleBottom + GAP + getLetterReachFromLayout(words).above;
  const y = Math.min(label.y, Math.max(middle, highest));
  return { ...label, y, bottom: label.bottom - (label.y - y) };
}
