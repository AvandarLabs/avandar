import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof LiteralDataText>, "slotContext"> & {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  container?: TextFitContainer;
  envelopeTexts?: readonly string[];
  yOffset?: number;
};

/** Checks exact data and keeps its whitespace markers at the painted pose. */
export function OutboxLiteral({
  slotId,
  fieldPath,
  container,
  envelopeTexts,
  yOffset = 0,
  ...paint
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getLiteralDataTextSlot({
    item: "atomic-outbox-commit",
    theme,
    slotId,
    fieldPath,
    text: paint.value,
    x: paint.x,
    y: paint.y + yOffset,
    width: STOCK_TEXT_CANVAS.width,
    envelopeTexts,
  });
  const measured = measureSlotForPaint({
    collector,
    slot: container
      ? withContainer({
          slot,
          container: { ...container, top: container.top + yOffset },
        })
      : slot,
  });
  return measured ? <LiteralDataText {...paint} /> : null;
}
