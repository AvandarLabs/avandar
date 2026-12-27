import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color" | "anchor"
> & {
  fieldPath: ReadonlyArray<string | number>;
  lineHeight: number;
  /** The paper around the text, in the same coordinates as `x` and `y`. */
  paper: Omit<TextFitContainer, "stroke">;
  /** Where the enclosing group rests on the canvas. */
  offset?: { x: number; y: number };
};

/**
 * One authored text of the report at the leading the whole report shares.
 * It is measured where its paper comes to rest and painted wherever the
 * enclosing group carries it, so its lines never rewrap in motion. Drawn by
 * `ReportHeader`, `ReportPageCopy` and `TrayLip`.
 */
export function ReportText({
  fieldPath,
  lineHeight,
  paper,
  offset = { x: 0, y: 0 },
  color,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slot = getWrappedSlotFromHint({
    ...label,
    x: label.x + offset.x,
    y: label.y + offset.y,
    tokenPath: "text.graphic.data",
    item: collector?.item ?? "report-page-bind",
    role: { ...tokens.text.graphic.data, lineHeight },
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId: fieldPath.join("."),
      fieldPath,
      container: {
        ...paper,
        left: paper.left + offset.x,
        top: paper.top + offset.y,
        stroke: scales.stroke(tokens.stroke.hairline) / 2,
      },
    },
  });
  return (
    <PaintedFitText
      fitted={measureSlotForPaint({ collector, slot })}
      position={{ x: label.x, y: label.y }}
      color={color}
    />
  );
}
