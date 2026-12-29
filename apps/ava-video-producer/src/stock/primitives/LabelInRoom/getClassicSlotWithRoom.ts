import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getLineAdvancesFromLayout } from "./getLineAdvancesFromLayout";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Just narrower than a line, so that its last word moves to the next one. */
const NARROWER = 1e-3;
/** Keeps letters that fit exactly from being moved closer by rounding. */
const ROUNDING = 1e-6;

type ClassicLayout = StockTextLayout & { profile: "classic" };

/** One way to break a label, and how far apart its letters may stand there. */
type Wrapping = {
  slot: WrappedTextSlot;
  layout: ClassicLayout;
  widestSpacing: number;
};

/** The parts its lines are made of: its words, and more for broken ones. */
function _getNumPieces({ lines }: Readonly<ClassicLayout>): number {
  return lines.join(" ").split(" ").length;
}

/** The widest letter spacing that keeps every line within a width. */
function _getWidestSpacing({
  layout,
  width,
}: Readonly<{ layout: ClassicLayout; width: number }>): number {
  const { fontSize } = layout.slot;
  return Math.min(
    ...getLineAdvancesFromLayout(layout).map((line) => {
      return (width - line.width) / (Math.max(1, line.numLetters) * fontSize);
    }),
  );
}

/**
 * Every way to break a label that breaks no more words than the first one,
 * from the fewest lines to the most it allows.
 */
function _getWrappings({
  slot,
  width,
  numPieces,
}: Readonly<{
  slot: WrappedTextSlot;
  /** The column its lines have to stay in. */
  width: number;
  numPieces?: number;
}>): Wrapping[] {
  const fitted = getTextFitInsideOwnBounds(slot);
  if (!fitted.ok || fitted.value.profile !== "classic") {
    return [];
  }
  const layout = fitted.value;
  const pieces = _getNumPieces(layout);
  if (pieces > (numPieces ?? pieces)) {
    return [];
  }
  return [
    { slot, layout, widestSpacing: _getWidestSpacing({ layout, width }) },
    ..._getWrappings({
      slot: { ...slot, width: layout.width - NARROWER },
      width,
      numPieces: pieces,
    }),
  ];
}

/**
 * The slot of a Classic label whose letters the theme sets apart. Lines of
 * Classic text are broken as if the theme had no letter spacing. Here a word
 * that then no longer fits moves to the next line, if there is room for that
 * line. Otherwise the letters move closer, only as far as it takes. Read by
 * `getSlotWithRoomForSpacing`.
 */
export function getClassicSlotWithRoom({
  slot,
  hasRoom,
}: Readonly<{
  slot: WrappedTextSlot;
  /** Whether there is room below for all of a layout's lines. */
  hasRoom: (layout: StockTextLayout) => boolean;
}>): WrappedTextSlot {
  const { role, width } = slot;
  const { letterSpacing = 0 } = role;
  const [first, ...others] = _getWrappings({ slot, width }).filter(
    ({ layout }) => {
      return hasRoom(layout);
    },
  );
  if (!first) {
    return slot;
  }
  const isFitting = ({ widestSpacing }: Wrapping): boolean => {
    return letterSpacing <= widestSpacing + ROUNDING;
  };
  const best = others.reduce((chosen, wrapping) => {
    return !isFitting(chosen) && wrapping.widestSpacing > chosen.widestSpacing
      ? wrapping
      : chosen;
  }, first);
  const spacing = Math.max(0, best.widestSpacing);
  return isFitting(best)
    ? best.slot
    : { ...best.slot, role: { ...role, letterSpacing: spacing } };
}
