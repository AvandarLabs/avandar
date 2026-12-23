import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The width a total takes in the theme's font, so `SessionTotal` can start
 * the caption after it. Text the theme cannot measure counts as 0
 * here, because `SessionTotalValue` reports it when it draws the same text.
 */
export function useTotalValueWidth({
  value,
  fontSize,
}: Readonly<{ value: number | string; fontSize: number }>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const measured = getStockTextLayoutFromSlot(
    getSingleLineSlotFromHint({
      item: "vaccination-session-balance",
      tokenPath: "text.graphic.data",
      // The total is painted without these three, whatever the role says.
      role: {
        ...role,
        letterSpacing: undefined,
        textTransform: undefined,
        fontVariantNumeric: undefined,
      },
      text: String(value),
      fontSize,
      x: 0,
      y: 0,
    }),
  );
  return measured.ok ? measured.value.width : 0;
}
