import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";

/** Large enough that whole pixels of a letter no longer matter. */
const MEASURED_SIZE = 1000;
/** Wider than any number at that size. */
const MEASURED_ROOM = 100 * MEASURED_SIZE;

/** What a painted number takes up, for each unit of its type size. */
export type NumberSpan = {
  /** From the first figure to the last, with the letter spacing between. */
  width: number;
  /**
   * The letter spacing a browser also adds after the last figure. Measured
   * lines end at the figure itself.
   */
  trailing: number;
};

/**
 * How wide a number is painted for each unit of type size in the theme's
 * value type, with its letter spacing. Read by `getChartLayoutFromInput` to
 * reserve room for numbers and to place them.
 */
export function getNumberSpanFromRole({
  value,
  role,
}: Readonly<{ value: number; role: ResolvedTypeStyle }>): NumberSpan {
  const text = String(value);
  const measured = getStockTextLayoutFromSlot(
    getSingleLineSlotFromHint({
      item: "stock-graphic",
      tokenPath: "text.graphic.value",
      role: {
        ...role,
        fontStyle: undefined,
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
  if (measured.ok && measured.value.profile === "generic") {
    return { width: measured.value.width / MEASURED_SIZE, trailing: 0 };
  }
  const plainWidth = ClassicTextMetrics.width({
    text,
    fontSize: MEASURED_SIZE,
    mono: role.fontId === "courier",
  });
  const { letterSpacing = 0 } = role;
  return {
    width: plainWidth / MEASURED_SIZE + (text.length - 1) * letterSpacing,
    trailing: letterSpacing,
  };
}
