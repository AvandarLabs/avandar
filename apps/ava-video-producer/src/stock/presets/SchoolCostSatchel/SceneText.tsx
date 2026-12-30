import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { type FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  fit: TextFitHint;
  slot: readonly [
    x: number,
    y: number,
    width: number,
    size: FitTextSize,
    lines: number,
  ];
  anchor?: "start" | "middle" | "end";
  color?: string;
};
/** Fixed scene text slots retain complete authored copy and whole graphemes. */
export function SceneText(props: Readonly<Props>): ReactNode {
  const { text, fit, slot, anchor, color } = props;
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const [x, y, width, fontSize, maxLines] = slot;
  const measured = measureSlotForPaint({
    collector,
    slot: getWrappedSlotFromHint({
      item: "school-cost-satchel",
      tokenPath: "text.graphic.data",
      ...{ text, x, y, width, fontSize, maxLines, role },
      anchor: anchor ?? "start",
      hint: fit,
      breakLongWords: true,
      normalizeWhitespace: true,
    }),
  });
  return <PaintedFitText fitted={measured} color={color} />;
}
