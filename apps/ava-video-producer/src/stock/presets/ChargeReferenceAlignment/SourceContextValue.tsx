import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  box: { x: number; y: number; width: number; height: number };
  radius: number;
  y: number;
  source: "invoice" | "reference";
  field: string;
  value: string;
};

function _getSlot({
  props: { box, radius, source, field, value, y },
  theme,
}: Readonly<{
  props: Readonly<Props>;
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
}>) {
  const x = box.x + 10;
  return withContainer({
    slot: getLiteralDataTextSlot({
      theme,
      item: "charge-reference-alignment",
      slotId: `${source}.${field}`,
      fieldPath: [source, field],
      text: value,
      x,
      y,
      width: box.width,
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-pill"
        : undefined,
    }),
    container: {
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      radius,
      stroke: 0.5,
    },
  });
}

/** Checks an exact value against the context cell at its painted position. */
export function SourceContextValue(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getSlot({ props, theme });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedLiteralDataText fitted={fitted} />;
}
