import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomySizes,
  getRoomyTypeFromRooms,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ID_LINE, LABEL_ROOMS } from "../labelRooms.constants";
import { getPairText } from "./getPairText";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Landmark } from "../getLandmarksFromInput";

/** The size the list is laid out for. */
const USUAL_SIZE = 12;

/** Whether the ID under a name ends above the coordinates. */
function _isIdClear({
  landmark: { label, id },
  role,
  fontSize,
}: Readonly<{
  landmark: Landmark;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): boolean {
  const { name, id: idRoom } = LABEL_ROOMS;
  if (label.trim() === "" || id.trim() === "") {
    return true;
  }
  const over = getRoomyLabelLayout({ ...name, text: label, role, fontSize });
  const under = getRoomyLabelLayout({ ...idRoom, text: id, role, fontSize });
  return (
    over !== undefined &&
    under !== undefined &&
    name.y +
      (fontSize - USUAL_SIZE) +
      getLastBaselineRise(over) +
      ID_LINE * fontSize +
      getLastLineDepthFromLayout(under) <=
      idRoom.bottom
  );
}

/** Every text of a landmark in the list, with its room. */
function _getRooms({
  landmark: { label, id, at },
  hasPairs,
}: Readonly<{ landmark: Landmark; hasPairs: boolean }>): LabelRoom[] {
  return [
    { ...LABEL_ROOMS.name, text: label },
    { ...LABEL_ROOMS.id, text: id },
    ...(hasPairs
      ? [
          { ...LABEL_ROOMS.sourcePair, text: getPairText(at.source) },
          { ...LABEL_ROOMS.targetPair, text: getPairText(at.target) },
        ]
      : []),
  ].filter(({ text }) => {
    return text.trim() !== "";
  });
}

/**
 * The one size of all words in the list, as large as the theme asks and the
 * columns allow. A larger name pushes its ID down, which counts as well.
 */
export function useListType({
  landmarks,
  hasPairs,
}: Readonly<{
  landmarks: readonly Landmark[];
  hasPairs: boolean;
}>): RoomyType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const clearSize = getRoomySizes(themeSize).find((fontSize) => {
    return (
      fontSize <= USUAL_SIZE ||
      landmarks.every((landmark) => {
        return _isIdClear({ landmark, role, fontSize });
      })
    );
  });
  return getRoomyTypeFromRooms({
    role,
    themeSize: clearSize ?? USUAL_SIZE,
    usualSize: USUAL_SIZE,
    rooms: landmarks.flatMap((landmark) => {
      return _getRooms({ landmark, hasPairs });
    }),
  });
}
