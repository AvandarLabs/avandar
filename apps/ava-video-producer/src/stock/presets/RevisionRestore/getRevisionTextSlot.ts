import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { INK } from "./revisionLayoutHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";

/** One authored text and the room it is set in. */
export type RevisionTextBox = {
  text: string;
  x: number;
  /** Baseline of the first line. */
  y: number;
  width: number;
  /** The text takes the first of these sizes that holds it. */
  fontSizes: readonly [FitTextSize, ...FitTextSize[]];
  maxLines: number;
  /** Where the next thing under the text begins. */
  bottom: number;
  /** Names the authored field, and what the text must stay inside. */
  fit: TextFitHint;
};

type Options = { box: RevisionTextBox; role: ResolvedTypeStyle };

/** The line height every font can be set at without its lines meeting. */
const SAFE_LINE_HEIGHT = 1.3;

function _getSlot({
  box,
  role,
  fontSize,
  lineHeight = role.lineHeight,
}: Readonly<
  Options & { fontSize: FitTextSize; lineHeight?: number }
>): WrappedTextSlot {
  const { fit, bottom: _bottom, fontSizes: _fontSizes, ...geometry } = box;
  return getWrappedSlotFromHint({
    ...geometry,
    fontSize,
    role: { ...role, lineHeight },
    hint: fit,
    item: "revision-restore",
    tokenPath: "text.graphic.data",
    normalizeWhitespace: true,
    breakLongWords: true,
  });
}

/**
 * The slot that `RevisionText` measures and paints. It keeps the theme's line
 * height unless the last line would then run into what stands below. In that
 * case the lines move together just enough to end above it.
 */
export function getRevisionTextSlot(
  options: Readonly<Options>,
): WrappedTextSlot {
  const { box, role } = options;
  const isFitting = (
    size: Readonly<{ fontSize: FitTextSize; lineHeight: number }>,
  ) => {
    return getTextFitInsideOwnBounds(_getSlot({ ...options, ...size })).ok;
  };
  const fontSize =
    box.fontSizes.find((size) => {
      return isFitting({ fontSize: size, lineHeight: SAFE_LINE_HEIGHT });
    }) ?? box.fontSizes[box.fontSizes.length - 1];
  const measured = getTextFitInsideOwnBounds(
    _getSlot({ ...options, fontSize, lineHeight: SAFE_LINE_HEIGHT }),
  );
  const numGaps = measured.ok
    ? getTextLinesFromLayout(measured.value).length - 1
    : 0;
  const room = box.bottom - fontSize * INK.below - box.y;
  const widest = room / (numGaps * fontSize);
  if (numGaps === 0 || (role.lineHeight ?? SAFE_LINE_HEIGHT) <= widest) {
    return _getSlot({ ...options, fontSize });
  }
  return _getSlot({
    ...options,
    fontSize,
    lineHeight: isFitting({ fontSize, lineHeight: widest })
      ? widest
      : SAFE_LINE_HEIGHT,
  });
}
