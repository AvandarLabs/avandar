import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color" | "anchor"
> & {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  canvasOffset: { x: number; y: number };
};

/** Measures wrapped text at its painted canvas pose and paints it locally. */
export function FractionMaterialTranslationFitText({
  slotId,
  fieldPath,
  canvasOffset,
  color,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    ...label,
    x: label.x + canvasOffset.x,
    y: label.y + canvasOffset.y,
    tokenPath: "text.graphic.data",
    item: collector?.item ?? "fraction-material-translation",
    role,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return (
    <PaintedFitText
      fitted={fitted}
      position={{ x: label.x, y: label.y }}
      color={color}
    />
  );
}
