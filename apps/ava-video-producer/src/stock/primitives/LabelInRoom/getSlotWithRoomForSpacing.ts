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
type Wrapping = { slot: WrappedTextSlot; widestSpacing: number };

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
    { slot, widestSpacing: _getWidestSpacing({ layout, width }) },
    ..._getWrappings({
      slot: { ...slot, width: layout.width - NARROWER },
      width,
      numPieces: pieces,
    }),
  ];
}

/**
 * The slot of a label whose letters the theme sets apart, so that its painted
 * lines stay in its column. Lines of Classic text are broken as if the theme
 * had no letter spacing. Here a word that then no longer fits moves to the
 * next line. When the label has no lines left for that, its letters move
 * closer, only as far as it takes. Fonts with measured letters need none of
 * this: their lines are broken with the spacing. Read by `useLabelInRoom`.
 */
export function getSlotWithRoomForSpacing(
  slot: Readonly<WrappedTextSlot>,
): WrappedTextSlot {
  const { role, width } = slot;
  const { letterSpacing = 0 } = role;
  const wrappings = letterSpacing > 0 ? _getWrappings({ slot, width }) : [];
  const [first, ...others] = wrappings;
  if (!first) {
    return slot;
  }
  const fitting = wrappings.find(({ widestSpacing }) => {
    return letterSpacing <= widestSpacing + ROUNDING;
  });
  if (fitting) {
    return fitting.slot;
  }
  const loosest = others.reduce((best, wrapping) => {
    return wrapping.widestSpacing > best.widestSpacing ? wrapping : best;
  }, first);
  const spacing = Math.max(0, loosest.widestSpacing);
  return { ...loosest.slot, role: { ...role, letterSpacing: spacing } };
}
