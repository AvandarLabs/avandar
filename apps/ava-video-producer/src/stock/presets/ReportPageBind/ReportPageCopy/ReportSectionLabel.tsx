import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReportPagePaper } from "../reportPaperGeometry";
import type { FitText } from "../../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color" | "anchor"
> & {
  fieldPath: ReadonlyArray<string | number>;
  offset: { x: number; y: number };
  fitMargins: number;
};

/** Measures ReportPageCopy on the canvas and paints inside its page group. */
export function ReportSectionLabel({
  fieldPath,
  offset,
  color,
  fitMargins,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const role = tokens.text.graphic.data;
  const slotId = fieldPath.join(".");
  const container = _getPaperContainer(
    offset,
    fitMargins,
    scales.corner(tokens.corner.chip),
  );
  const slot = getWrappedSlotFromHint({
    ...label,
    x: label.x + offset.x,
    y: label.y + offset.y,
    tokenPath: "text.graphic.data",
    item: collector?.item ?? "report-page-bind",
    role,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath, container },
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

function _getPaperContainer(
  offset: Props["offset"],
  fitMargins: number,
  radius: number,
): TextFitContainer {
  const { x, y, width, height } = getReportPagePaper(fitMargins);
  return {
    left: offset.x + x,
    top: offset.y + y,
    width,
    height,
    radius,
    stroke: 0.5,
  };
}
