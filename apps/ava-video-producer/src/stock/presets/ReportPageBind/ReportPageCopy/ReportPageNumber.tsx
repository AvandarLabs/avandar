import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReportPagePaper } from "../reportPaperGeometry";
import type { MeasuredSvgTextFit } from "../../../graphics-common/MeasuredSvgText";
import type { ReactNode } from "react";

function _getPageNumberFit({
  index,
  fitMargins,
  radius,
}: Readonly<{
  index: number;
  fitMargins: number;
  radius: number;
}>): MeasuredSvgTextFit {
  const { x, y, width, height } = getReportPagePaper(fitMargins);
  return {
    slotId: `sections.${index}.pageNumber`,
    fieldPath: ["showPageNumbers"],
    container: { left: x, top: y, width, height, radius, stroke: 0.5 },
  };
}

type Props = {
  index: number;
  offset: { x: number; y: number };
  margins: number;
  fitMargins: number;
  accent: string;
};

/** Paints ReportPageCopy's ordinal and measures it in canvas coordinates. */
export function ReportPageNumber({
  index,
  offset,
  margins,
  fitMargins,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <MeasuredSvgText
      role="data"
      fit={_getPageNumberFit({
        index,
        fitMargins,
        radius: scales.corner(tokens.corner.chip),
      })}
      offset={offset}
      nativePresentation={{ opacity: margins }}
    >
      <text
        data-page-number={index + 1}
        x={-4}
        y={112}
        fill={accent}
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
        fontSize={tokens.text.graphic.data.fontSize}
        textAnchor="middle"
        opacity={margins}
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
