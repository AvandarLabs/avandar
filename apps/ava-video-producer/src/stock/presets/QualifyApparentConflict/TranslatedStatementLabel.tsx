import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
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

/** Measures statement labels on the canvas and paints inside the group. */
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
  if (!fitted) {
    return null;
  }
  const fill = color ?? role.color;
  const localSlot = { ...slot, x };
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={{ ...fitted, slot: localSlot }} color={fill} />
  ) : (
    <GenericFitText
      fitted={{ ...fitted, slot: localSlot }}
      color={fill}
      slotId={slotId}
    />
  );
}
