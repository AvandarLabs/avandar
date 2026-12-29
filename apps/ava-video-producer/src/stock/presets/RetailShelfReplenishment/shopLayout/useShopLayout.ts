import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShopLayout, type ShopLayout } from "./getShopLayout";
import { NAME } from "./shopLayout.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../RetailShelfReplenishment.schema";

/** The closest line height a name is ever set at. */
const NAME_LINE_HEIGHT = 1.3;

/** How many lines a good's name takes in the theme's type. */
function _getNumLines({
  text,
  role,
}: Readonly<{ text: string; role: ResolvedTypeStyle }>): number {
  const measured = getStockTextLayoutFromSlot(
    getWrappedSlotFromHint({
      ...NAME,
      text,
      role,
      item: "retail-shelf-replenishment",
      tokenPath: "text.graphic.data",
      x: 0,
      y: 0,
      normalizeWhitespace: true,
      breakLongWords: true,
    }),
  );
  // A name no font can draw is reported where it is painted, not here.
  return measured.ok
    ? Math.max(1, getTextLinesFromLayout(measured.value).length)
    : 1;
}

/**
 * The shop's layout for an input, with room for what the theme prints. There
 * is room for the counts even when they are hidden, so that showing them
 * moves nothing.
 */
export function useShopLayout({
  goods,
}: Readonly<Pick<Input, "goods">>): ShopLayout {
  const { data, secondary } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  return getShopLayout({
    goods,
    print: {
      numNameLines: goods.map(({ label }) => {
        return _getNumLines({ text: label, role: data });
      }),
      advance: NAME.fontSize * NAME_LINE_HEIGHT,
      countSize: secondary.fontSize,
    },
  });
}
