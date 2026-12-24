import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";

/** Large enough that whole pixels of a letter no longer matter. */
const MEASURED_SIZE = 1000;
/** Wider than any number at that size. */
const MEASURED_ROOM = 100 * MEASURED_SIZE;

/**
 * How wide a number is painted for each unit of type size in the theme's
 * value type. Read by `getChartLayoutFromInput` to reserve room for numbers
 * and to place them. Like the text painter, it leaves out letter spacing.
 */
export function getNumberWidthFromRole({
  value,
  role,
}: Readonly<{ value: number; role: ResolvedTypeStyle }>): number {
  const text = String(value);
  const measured = getStockTextLayoutFromSlot(
    getSingleLineSlotFromHint({
      item: "stock-graphic",
      tokenPath: "text.graphic.value",
      role: {
        ...role,
        fontStyle: undefined,
        letterSpacing: undefined,
        textTransform: undefined,
        fontVariantNumeric: undefined,
        strokeWidth: undefined,
      },
      text,
      fontSize: MEASURED_SIZE,
      x: 0,
      y: 0,
      hint: { width: MEASURED_ROOM },
    }),
  );
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Layout uses the result only when it holds the glyph widths that are drawn.
   * Classic numbers are painted by the browser, so theirs are looked up.
   */
  const isMeasured = measured.ok && measured.value.profile === "generic";
  const width = isMeasured
    ? measured.value.width
    : ClassicTextMetrics.width({
        text,
        fontSize: MEASURED_SIZE,
        mono: role.fontId === "courier",
      });
  return width / MEASURED_SIZE;
}
