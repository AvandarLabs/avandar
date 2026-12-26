import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getRoomySizes } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

/** How large the exact names are set, and how far their letters stand apart. */
export type GroupNameType = {
  fontSize: number;
  letterSpacing: number | undefined;
};

/** The largest letters that fit over and under what the names stand next to. */
const MOST_SIZE = 14;

/** How wide a name is without the theme's spacing, in parts of its size. */
function _getWidthShare({
  theme,
  text,
}: Readonly<{ theme: ResolvedVideoTheme; text: string }>): number {
  const { fontSize } = theme.semantic.text.graphic.data;
  const slot = getLiteralDataTextSlot({
    ...{ theme, text, x: 0, y: fontSize, width: STOCK_TEXT_CANVAS.width },
    item: "nested-drilldown-window",
    slotId: "group.width",
    fieldPath: ["records"],
  });
  const { letterSpacing: _spacing, ...role } = slot.role;
  const measured = getTextFitInsideOwnBounds({ ...slot, role });
  return measured.ok
    ? getPaintedWidthFromLayout(measured.value) / fontSize
    : Infinity;
}

/**
 * One type for every group name of an input: the theme's own size and letter
 * spacing, as far as the longest name has room for them.
 */
export function getGroupNameType({
  theme,
  names,
  room,
}: Readonly<{
  theme: ResolvedVideoTheme;
  names: readonly string[];
  /** The narrowest room a name stands in. */
  room: number;
}>): GroupNameType {
  const role = theme.semantic.text.graphic.data;
  const shares = names.map((text) => {
    return _getWidthShare({ theme, text });
  });
  const sizes = getRoomySizes(Math.min(role.fontSize, MOST_SIZE));
  const fontSize =
    sizes.find((size) => {
      return Math.max(...shares) * size <= room;
    }) ?? sizes[sizes.length - 1];
  const free = Math.min(
    ...shares.map((share, index) => {
      return Math.max(0, room / fontSize - share) / names[index].length;
    }),
  );
  return {
    fontSize,
    letterSpacing: role.letterSpacing && Math.min(role.letterSpacing, free),
  };
}

/** How wide a name is painted, for what stands to its right. */
export function getGroupNameWidth({
  theme,
  text,
  type: { fontSize, letterSpacing = 0 },
}: Readonly<{
  theme: ResolvedVideoTheme;
  text: string;
  type: GroupNameType;
}>): number {
  const spacing = Math.max(0, letterSpacing) * text.length;
  return (_getWidthShare({ theme, text }) + spacing) * fontSize;
}
