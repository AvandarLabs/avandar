import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof LiteralDataText>, "slotContext"> & {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  container?: TextFitContainer;
};

/** Checks exact data and keeps its whitespace markers at the painted pose. */
export function CacheLiteral({
  slotId,
  fieldPath,
  container,
  ...paint
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getLiteralDataTextSlot({
    item: "cache-reuse",
    theme,
    slotId,
    fieldPath,
    text: paint.value,
    x: paint.x,
    y: paint.y,
    width: STOCK_TEXT_CANVAS.width,
    unsupportedGeometry:
      container && theme.semantic.sketch.box.roughness
        ? "rough-box"
        : undefined,
  });
  const measured = measureSlotForPaint({
    collector,
    slot: container ? withContainer({ slot, container: container }) : slot,
  });
  return measured ? <LiteralDataText {...paint} /> : null;
}
