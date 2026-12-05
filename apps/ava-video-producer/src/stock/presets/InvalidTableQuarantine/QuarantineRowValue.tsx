import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  box: { x: number; y: number; width: number; height: number };
  y: number;
  fieldPath: Array<string | number>;
  slotId: string;
  value: string;
};

/** Measures the row's exact displayed value inside its current cell. */
export function QuarantineRowValue({
  box,
  y,
  fieldPath,
  slotId,
  value,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const x = box.x + 20;
  const slot = getLiteralDataTextSlot({
    theme,
    item: "invalid-table-quarantine",
    fieldPath,
    slotId,
    text: value,
    x,
    y,
    width: box.width - 1,
    availableBounds: {
      x: box.x + 0.5,
      y: box.y + 0.5,
      width: box.width - 1,
      height: box.height - 1,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
  });
  return measureSlotForPaint({ collector, slot }) ? (
    <LiteralDataText {...{ value, x, y }} slotContext={slot} />
  ) : null;
}
