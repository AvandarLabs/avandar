import { valLte } from "@avandar/utils";
import { cacheByOwnerAndContent } from "../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import {
  FIT_TEXT_SIZES,
  type FitTextSize,
  getTextLinesFromLayout,
} from "../FitText/wrapTextToLines";
import { getLastBaselineRise } from "../LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../LabelInRoom/getLastLineDepthFromLayout";
import { getRoomyLabelSlot } from "../LabelInRoom/getRoomyLabelSlot";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The room of a label, from its usual first baseline down. */
export type LabelRoom = {
  text: string;
  width: number;
  maxLines: number;
  y: number;
  bottom: number;
};

/** The size of some labels, and how much lower they start for it. */
export type RoomyType = {
  fontSize: FitTextSize;
  /** Larger letters start lower, so their tops stay in place. */
  drop: number;
};

/** The most lines a label is measured on when nothing else limits it. */
const MOST_LINES = 8;

/** The supported sizes up to the theme's own, the largest first. */
export function getRoomySizes(themeSize: number): FitTextSize[] {
  const sizes = FIT_TEXT_SIZES.filter(valLte(themeSize));
  return sizes.length > 0 ? [...sizes].reverse() : [FIT_TEXT_SIZES[0]];
}

/** A label as the theme sets it in a column, or undefined if it cannot be. */
export function getRoomyLabelLayout({
  role,
  fontSize,
  ...room
}: Readonly<
  Pick<LabelRoom, "text" | "width"> &
    Partial<Pick<LabelRoom, "maxLines">> & {
      role: ResolvedTypeStyle;
      fontSize: FitTextSize;
    }
>): StockTextLayout | undefined {
  const measured = getTextFitInsideOwnBounds(
    getRoomyLabelSlot({
      maxLines: MOST_LINES,
      ...room,
      role,
      fontSize,
      x: 0,
      y: fontSize,
      bottom: Infinity,
      item: "roomy-label",
      fit: { slotId: "themed-type", fieldPath: [] },
    }),
  );
  return measured.ok ? measured.value : undefined;
}

/** Whether a label keeps its words whole and ends above its room's bottom. */
function _isFitting({
  room,
  role,
  type: { fontSize, drop },
}: Readonly<{
  room: LabelRoom;
  role: ResolvedTypeStyle;
  type: RoomyType;
}>): boolean {
  const layout = getRoomyLabelLayout({ ...room, role, fontSize });
  if (!layout) {
    return false;
  }
  const lowest =
    room.y +
    drop +
    getLastBaselineRise(layout) +
    getLastLineDepthFromLayout(layout);
  const words = room.text.trim().split(/\s+/u).join(" ");
  return (
    lowest <= room.bottom && getTextLinesFromLayout(layout).join(" ") === words
  );
}

type RoomyTypeInput = {
  themeSize: number;
  usualSize: number;
  rooms: readonly LabelRoom[];
};

/** Every frame asks for the sizes of the same labels, so they are kept. */
const findRoomyType = cacheByOwnerAndContent(
  (
    role: ResolvedTypeStyle,
    { themeSize, usualSize, rooms }: RoomyTypeInput,
  ): RoomyType => {
    const types = getRoomySizes(themeSize).map((fontSize) => {
      return { fontSize, drop: Math.max(0, fontSize - usualSize) };
    });
    return (
      types.find((type) => {
        return (
          type.fontSize <= usualSize ||
          rooms.every((room) => {
            return _isFitting({ room, role, type });
          })
        );
      }) ?? types[types.length - 1]
    );
  },
);

/**
 * The size of labels that belong together. A theme's larger step is followed
 * as far as whole words fit every room, and a smaller one always.
 */
export function getRoomyTypeFromRooms({
  role,
  ...input
}: Readonly<RoomyTypeInput & { role: ResolvedTypeStyle }>): RoomyType {
  return findRoomyType(role, input);
}
