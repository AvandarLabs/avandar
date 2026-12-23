import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  box: { x: number; y: number; width: number; height: number };
  x: number;
  y: number;
  index: number;
  value: string;
  isOutput?: boolean;
};

function _getSlot({
  props: { box, x, y, index, value, isOutput },
  theme,
}: Readonly<{
  props: Readonly<Props>;
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
}>) {
  return getLiteralDataTextSlot({
    theme,
    item: "late-type-evidence",
    slotId: `values.${index}.${isOutput ? "output" : "source"}`,
    fieldPath: ["values", index],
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

/** Holds the lexical value inside the source or moving output cell. */
export function EvidenceLiteralValue(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getSlot({ props, theme });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedLiteralDataText fitted={fitted} />;
}
