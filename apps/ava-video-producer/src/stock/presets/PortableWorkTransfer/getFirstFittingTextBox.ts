import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** A column a text may be set in, with its size and line budget. */
export type TextBox = {
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

type TextOptions = { text: string; role: ResolvedTypeStyle };

/** Whether a text fits a column under the theme's own text measurement. */
export function isTextInsideBox({
  text,
  role,
  box,
}: Readonly<TextOptions & { box: TextBox }>): boolean {
  return getTextFitInsideOwnBounds(
    getWrappedSlotFromHint({
      ...box,
      text,
      role,
      item: "portable-work-transfer",
      tokenPath: "text.graphic.data",
      normalizeWhitespace: true,
      breakLongWords: true,
    }),
  ).ok;
}

/**
 * The first column that holds a text, so a long word only changes the size
 * or the width it needs to. Falls back to the last column, whose own check
 * then names what is wrong with a text that fits none, for example a
 * character the font lacks. Use it for text whose room depends on the layout,
 * such as the captions over a narrow folio.
 */
export function getFirstFittingTextBox({
  boxes,
  ...options
}: Readonly<
  TextOptions & { boxes: readonly [TextBox, ...TextBox[]] }
>): TextBox {
  return (
    boxes.find((box) => {
      return isTextInsideBox({ ...options, box });
    }) ?? boxes[boxes.length - 1]
  );
}
