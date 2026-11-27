import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { SvgFrames } from "../../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { SvgTextWidth } from "../../../../../../tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextWidth";
import { type Input } from "../../ResumableByteTransfer.schema";

/**
 * Makes fresh fixture state for the full retry caption identifies every
 * exact checkpoint with offsets shown or hidden.
 */
export function makeFullRetryCaptionIdentifiesCaptionFromCaption({
  caption,
  input,
}: Readonly<{
  caption: string;
  input: Readonly<Input>;
}>): { x: number; fontSize: number; right: number } {
  const x = SvgAttributes.getNumberFromMarkup({
      attributes: caption,
      name: "x",
    }),
    fontSize = SvgAttributes.getNumberFromMarkup({
      attributes: caption,
      name: "font-size",
    });
  const right =
    x +
    SvgTextWidth.getMetricsFromSvgAttributes({
      text: input.labels.retry,
      attributes: SvgFrames.getSvgAttributes(caption),
      fallbackFontSize: fontSize,
    }).width;
  return { x, fontSize, right };
}
