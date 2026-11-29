import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../contracts/stockTextLayout/StockTextLayoutContract.types";
/** Resolves a chart inventory in the same scope as its drawing. */
export function useChartTextSlots<Input>(
  input: Input,
  producer: (
    context: StockTextSlotContext<Input>,
  ) => readonly SingleLineTextSlot[],
): Readonly<{
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
  textSlots: readonly SingleLineTextSlot[];
}> {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return {
    atomic: theme.atomic,
    textSlots: producer({ input, theme, canvas: { width: 960, height: 600 } }),
  };
}
