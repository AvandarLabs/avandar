import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMovableLabelLayout } from "./getMovableLabelLayout";

/** How wide a label is painted, for what stands right after it. */
export function usePaintedWidth(
  label: Readonly<Omit<Parameters<typeof getMovableLabelLayout>[0], "role">>,
): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getMovableLabelLayout({ ...label, role });
  const width = layout ? getPaintedWidthFromLayout(layout) : 0;
  return Math.min(width, label.room.width);
}
