import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSlotFromText } from "./layout/getSlotFromText";
import type { PlacedText } from "./layout/TextBlock.types";
import type { ReactNode } from "react";

type Props = { text: PlacedText; color?: string };

/** Paints one text where the layout put it. */
export function UncertaintyText({ text, color }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const { inkWidth: _inkWidth, numLines: _numLines, ...block } = text;
  const slot = getSlotFromText({ text: block, role });
  return (
    <PaintedFitText
      fitted={measureSlotForPaint({ collector, slot })}
      color={color}
    />
  );
}
