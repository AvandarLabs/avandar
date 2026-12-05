import { FitText } from "../../primitives/FitText/FitText";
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

/** Measures the numeral inside its circle at the current translation. */
export function GisBadgeNumber({
  index,
  x,
  y,
  radius,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const props = {
    text: String(index + 1),
    width: 20,
    fontSize: 12 as const,
    maxLines: 1,
    anchor: "middle" as const,
    normalizeWhitespace: true,
  };
  const slot = getWrappedSlotFromHint({
    ...props,
    x,
    y: y + 4,
    item: "gis-layer-intersection-tally",
    role: tokens.text.graphic.data,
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
        ? "rough-pill"
        : undefined,
    },
  });
  return measureSlotForPaint({ collector, slot }) ? (
    <FitText {...props} x={0} y={4} fit={{ slotId: slot.slotId, skip: true }} />
  ) : null;
}
