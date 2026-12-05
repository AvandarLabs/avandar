import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color"
> & { fieldPath: ReadonlyArray<string | number> };

/** Paints measured lines at their authored positions on the caption rails. */
export function ConvoyLabel({
  fieldPath,
  color,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    ...label,
    role,
    item: "convoy-route-detour",
    tokenPath: "text.graphic.data",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath, bounds: STOCK_TEXT_CANVAS },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const fill = color ?? role.color;
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={fill} />
  ) : (
    <GenericFitText fitted={fitted} color={fill} slotId={slotId} />
  );
}
