import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./ScopeAperture.schema";
import type { ReactNode } from "react";

type Props = {
  index: number;
  topic: Input["topics"][number];
  offset: { x: number; y: number };
  color: string;
  aperture?: TextFitContainer;
};

/** Measures the moving label on the canvas and paints it locally. */
export function TopicLabel({
  index,
  topic,
  offset,
  color,
  aperture,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = `topics.${index}.label`;
  const slot = getWrappedSlotFromHint({
    item: "scope-aperture",
    tokenPath: "text.graphic.data",
    role,
    text: topic.label,
    x: offset.x,
    y: offset.y,
    width: topic.included ? 420 : 180,
    fontSize: 16,
    maxLines: topic.included ? 1 : 4,
    anchor: "middle",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId,
      fieldPath: ["topics", index, "label"],
      container: aperture,
    },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return (
    <PaintedFitText fitted={fitted} position={{ x: 0, y: 0 }} color={color} />
  );
}
