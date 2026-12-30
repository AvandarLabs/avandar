import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ProseSemanticRole } from "../ProseSemanticRoles";

type Options = {
  role: ProseSemanticRole;
  fragmentIndex: number;
  /** The card at this moment. */
  box: StockTextRectangle;
  radius: number;
  strokeWidth: number;
  isMoving: boolean;
};

/**
 * What the words of a card must stay inside. Themes whose cards are drawn by
 * hand, or whose travel leaves its path, name themselves as the reason why a
 * measured font is refused.
 */
export function useCardFitHints({
  role,
  fragmentIndex,
  box: { x, y, width, height },
  radius,
  strokeWidth,
  isMoving,
}: Readonly<Options>): { name: TextFitHint; value: TextFitHint } {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const travel = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [],
  });
  const container = {
    ...{ left: x, top: y, width, height, radius },
    stroke: strokeWidth / 2,
  };
  return {
    name: {
      slotId: `observations.${role}.${isMoving ? "movingLabel" : "label"}`,
      fieldPath: ["fragments", fragmentIndex, "role"],
      container,
      unsupportedGeometry: sketch.box.roughness ? "rough-box" : undefined,
      ...(isMoving ? travel : undefined),
    },
    value: {
      slotId: `observations.${role}.value`,
      fieldPath: ["fragments", fragmentIndex, "text"],
      bounds: { x, y, width, height },
      ...travel,
    },
  };
}
