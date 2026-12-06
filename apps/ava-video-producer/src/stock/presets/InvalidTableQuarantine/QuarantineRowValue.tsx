import { GenericLiteralDataText } from "../../primitives/LiteralDataText/GenericLiteralDataText";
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

function _getSlot(
  { box, y, fieldPath, slotId, value }: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
) {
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

/** Measures the row's exact displayed value inside its current cell. */
export function QuarantineRowValue(props: Readonly<Props>): ReactNode {
  const { value } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getSlot(props, theme);
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const { x, y } = slot;
  return fitted.profile === "classic" ? (
    <LiteralDataText {...{ value, x, y }} />
  ) : (
    <GenericLiteralDataText
      {...{ value, x, y }}
      highlight={theme.semantic.color.highlight}
      role={slot.role}
      style={{ ...fitted.style, textTransform: "none" }}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    />
  );
}
