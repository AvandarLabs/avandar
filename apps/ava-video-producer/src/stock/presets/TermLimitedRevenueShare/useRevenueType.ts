import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { formatRevenueAmount } from "./formatRevenueAmount";
import { getPeriodAmounts } from "./getPeriodAmounts";
import { LEGEND, REVENUE_LAYOUTS, WORD_ROOMS } from "./revenueLayout.constants";
import { PARTS } from "./usePartColors";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./TermLimitedRevenueShare.schema";

/** The sizes of words and numbers that belong together. */
export type RevenueType = {
  /** What the picture is about. */
  title: RoomyType;
  /** The unit, the receipts and the names of the periods. */
  words: RoomyType;
  /** The legend and the note at the foot. */
  notes: RoomyType;
  /** Every number, on the scales and beside the bars. */
  numbers: number;
};

/** The largest numbers that both layouts have the height for. */
const LARGEST_NUMBER = 48;
/** A size at which the rounding of a measurement no longer matters. */
const MEASURED_SIZE = 100;
/** A size that is cut to its room is one of this many for each unit. */
const SIZE_STEPS = 10;

/** How wide a number is for each unit of its size. */
function _getRelativeWidth({
  text,
  role,
}: Readonly<{ text: string; role: ResolvedTypeStyle }>): number {
  const layout = getTextFitInsideOwnBounds(
    getSingleLineSlotFromHint({
      item: "revenue-number",
      tokenPath: "text.graphic.data",
      role: { ...role, letterSpacing: undefined },
      text,
      fontSize: MEASURED_SIZE,
      x: 0,
      y: 2 * MEASURED_SIZE,
      hint: { slotId: "revenue-number", fieldPath: [] },
    }),
  );
  return layout.ok
    ? getPaintedWidthFromLayout(layout.value) / MEASURED_SIZE
    : text.length;
}

/** The size of the theme's numbers, smaller only where they need it. */
function _getNumberSize({
  input,
  role,
}: Readonly<{ input: Input; role: ResolvedTypeStyle }>): number {
  const [{ amounts }] = REVENUE_LAYOUTS[input.arrangementLayout].periods;
  const { money } = input;
  const texts = input.showAmounts
    ? input.periods.flatMap((_period, index) => {
        return getPeriodAmounts({ input, index }).amounts.map((amount) => {
          return formatRevenueAmount({ amount, money });
        });
      })
    : [];
  const mostSizes = texts.map((text) => {
    const widest = amounts.width / _getRelativeWidth({ text, role });
    return Math.floor(widest * SIZE_STEPS) / SIZE_STEPS;
  });
  return Math.min(role.fontSize, LARGEST_NUMBER, ...mostSizes);
}

/** One size for each group of words, whatever the frame shows of it. */
export function useRevenueType(input: Input): RevenueType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { arrangement, copy, money, periods, arrangementLayout } = input;
  const { title, unit, receipts, example } = WORD_ROOMS;
  const names = periods.map(({ label: text }, index) => {
    return { ...REVENUE_LAYOUTS[arrangementLayout].periods[index].name, text };
  });
  const legend = PARTS.map((part) => {
    return { ...LEGEND.name, text: copy[part] };
  });
  return {
    title: useRoomyType({
      step: "xl",
      rooms: [{ ...title, text: arrangement.label }],
    }),
    words: useRoomyType({
      step: "xs",
      rooms: [
        { ...unit, text: money.unitLabel },
        { ...receipts, text: copy.receipts },
        ...names,
      ],
    }),
    notes: useRoomyType({
      step: "3xs",
      rooms: [{ ...example, text: copy.example }, ...legend],
    }),
    numbers: _getNumberSize({ input, role }),
  };
}
