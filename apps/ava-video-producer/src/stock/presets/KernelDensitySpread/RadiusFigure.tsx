import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { withKernelRadiusEnvelope } from "./getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope";
import { COLUMN } from "./kernelPlaces.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  text: string;
  x: number;
  y: number;
  fontSize: FitTextSize;
};

/** A radius with room for every other one that it passes on its way. */
export function RadiusFigure({
  input,
  text,
  x,
  y,
  fontSize,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    item: "kernel-density-spread",
    tokenPath: "text.graphic.data",
    ...{ role, text, x, y, fontSize },
    width: COLUMN.x + COLUMN.width - x,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId: "radii", fieldPath: ["radii"] },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: withKernelRadiusEnvelope(slot, input, theme),
  });
  return <PaintedFitText fitted={fitted} />;
}
