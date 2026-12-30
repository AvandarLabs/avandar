import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  box: { x: number; y: number; width: number; height: number };
  y: number;
  fieldPath: Array<string | number>;
  slotId: string;
  value: string;
  isWithheld: boolean;
};

/** Every bar is this size, so it tells nothing about the value behind it. */
const WITHHELD_BAR = { width: 200, height: 10 };

function _getSlot({
  props: { box, y, fieldPath, slotId, value },
  theme,
}: Readonly<{
  props: Readonly<Props>;
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
}>) {
  const x = box.x + 20;
  return getLiteralDataTextSlot({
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
}

/**
 * One row's exact value, or a bar in its place while it is withheld. The value
 * is measured either way, so one that does not fit is refused on any frame.
 */
export function QuarantineRowValue(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getSlot({ props, theme });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!props.isWithheld) {
    return <PaintedLiteralDataText fitted={fitted} />;
  }
  return (
    <rect
      data-withheld-value="true"
      x={slot.x}
      y={props.box.y + (props.box.height - WITHHELD_BAR.height) / 2}
      {...WITHHELD_BAR}
      fill={theme.semantic.color.line}
    />
  );
}
