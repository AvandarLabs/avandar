import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../../primitives/FitText/FitText";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color" | "anchor"
> & {
  fieldPath: ReadonlyArray<string | number>;
  offset: { x: number; y: number };
};

/** Measures ReportPageCopy on the canvas and paints inside its page group. */
export function ReportSectionLabel({
  fieldPath,
  offset,
  color,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const role = tokens.text.graphic.data;
  const slotId = fieldPath.join(".");
  // Text stays fixed within the page while the paper grows around it.
  const slot = getWrappedSlotFromHint({
    ...label,
    x: label.x + offset.x,
    y: label.y + offset.y,
    tokenPath: "text.graphic.data",
    item: collector?.item ?? "report-page-bind",
    role,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId,
      fieldPath,
      container: _getSettledPaperContainer(
        offset,
        scales.corner(tokens.corner.chip),
      ),
    },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const positioned = { ...fitted, slot: { ...slot, x: label.x, y: label.y } };
  return positioned.profile === "classic" ? (
    <ClassicFitText fitted={positioned} color={color ?? role.color} />
  ) : (
    <GenericFitText
      fitted={positioned}
      color={color ?? role.color}
      slotId={slotId}
    />
  );
}

function _getSettledPaperContainer(offset: Props["offset"], radius: number) {
  return {
    left: offset.x - 16,
    top: offset.y - 8,
    width: 800,
    height: 136,
    radius,
    stroke: 0.5,
  };
}
