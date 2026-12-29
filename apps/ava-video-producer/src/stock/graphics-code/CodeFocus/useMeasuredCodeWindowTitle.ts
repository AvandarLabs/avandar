import { getCodeWindowTitleSlot } from "../../presets/legacy/getCodeTextSlot";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Measures the shared window title in the panel header at its paint site. */
export function useMeasuredCodeWindowTitle(
  item: string,
  text: string,
): SingleLineTextSlot | undefined {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const title = getCodeWindowTitleSlot({ item, text, theme });
  const header = title.availableBounds;
  const left = 70 + shapes.stroke(theme.components.Panel.strokeWidth) / 2;
  const slot = {
    ...title,
    availableBounds: header && {
      ...header,
      x: left,
      width: header.x + header.width - left,
    },
  };
  return measureSlotForPaint({ collector, slot }) ? slot : undefined;
}
