import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  x: number;
  y: number;
  radius: number;
  strokeWidth: number;
};

function _getBadgeSlot({
  props,
  tokens,
}: Readonly<{
  props: Readonly<Props>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
}>) {
  const { index, x, y, radius, strokeWidth } = props;
  const role = tokens.text.graphic.data;
  return getWrappedSlotFromHint({
    text: String(index + 1),
    width: 20,
    fontSize: 12,
    maxLines: 1,
    anchor: "middle",
    normalizeWhitespace: true,
    x,
    y: y + 4,
    item: "gis-layer-intersection-tally",
    role,
    tokenPath: "text.graphic.data",
    breakLongWords: false,
    hint: {
      slotId: `households.${index}.badge`,
      fieldPath: ["households", index],
      container: {
        left: x - radius,
        top: y - radius,
        width: radius * 2,
        height: radius * 2,
        radius,
        stroke: strokeWidth / 2,
      },
      unsupportedGeometry: tokens.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
    },
  });
}

/** Measures the numeral at its current translation and paints it locally. */
export function GisBadgeNumber(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = _getBadgeSlot({ props, tokens });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedFitText fitted={fitted} position={{ x: 0, y: 4 }} />;
}
