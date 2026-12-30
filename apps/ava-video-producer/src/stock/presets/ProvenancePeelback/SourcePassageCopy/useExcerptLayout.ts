import { LEAST_LINE_HEIGHT } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Letters that a theme sets apart can take more lines, and those move together
 * as far as it takes. Any other excerpt keeps the theme's line height, and one
 * that then leaves its sheet is refused.
 */
function _getSpacedRole({
  slot,
  bottom,
}: Readonly<{ slot: WrappedTextSlot; bottom: number }>): ResolvedTypeStyle {
  const { letterSpacing = 0 } = slot.role;
  return letterSpacing > 0 ? getTypeStyleWithRoom({ slot, bottom }) : slot.role;
}

/** The theme's type style, with room between two lines for an underline. */
function _withUnderlineRoom(role: ResolvedTypeStyle): ResolvedTypeStyle {
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  return lineHeight < LEAST_LINE_HEIGHT
    ? { ...role, lineHeight: LEAST_LINE_HEIGHT }
    : role;
}

/**
 * Measures an excerpt inside its sheet, at the letter spacing it has room for.
 * `SourcePassageCopy` paints it, and underlines the first line of the cited
 * one.
 */
export function useExcerptLayout({
  excerpt,
  isCited,
}: Readonly<{ excerpt: LabelRoom; isCited: boolean }>):
  | StockTextLayout
  | undefined {
  const collector = useTextFitCollector();
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { bottom } = excerpt;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...excerpt,
      item: "provenance-peelback",
      role: isCited ? _withUnderlineRoom(data) : data,
    }),
  });
  const role = _getSpacedRole({ slot, bottom });
  return measureSlotForPaint({ collector, slot: { ...slot, role } });
}
