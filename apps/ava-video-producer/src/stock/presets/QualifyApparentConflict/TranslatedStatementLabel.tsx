import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof FitText>, "fit" | "slotContext"> & {
  offsetX: number;
  fieldPath: ReadonlyArray<string | number>;
};

/** Measures canvas bounds for ContextStatement and StatementContext. */
export function TranslatedStatementLabel({
  x,
  offsetX,
  color,
  fieldPath,
  breakLongWords = false,
  normalizeWhitespace = false,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    ...label,
    x: x + offsetX,
    role,
    item: "qualify-apparent-conflict",
    tokenPath: "text.graphic.data",
    hint: { slotId, fieldPath, bounds: STOCK_TEXT_CANVAS },
    breakLongWords,
    normalizeWhitespace,
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedFitText fitted={fitted} position={{ x }} color={color} />;
}
