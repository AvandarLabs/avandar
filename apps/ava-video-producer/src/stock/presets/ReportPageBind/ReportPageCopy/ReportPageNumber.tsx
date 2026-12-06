import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** Paints ReportPageCopy's ordinal and measures it in canvas coordinates. */
export function ReportPageNumber({
  index,
  offset,
  margins,
  accent,
}: Readonly<{
  index: number;
  offset: { x: number; y: number };
  margins: number;
  accent: string;
}>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <MeasuredSvgText
      role="data"
      fit={_getPageNumberFit(index, scales.corner(tokens.corner.chip))}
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

function _getPageNumberFit(index: number, radius: number) {
  // The number stays fixed while the page margin grows around it.
  return {
    slotId: `sections.${index}.pageNumber`,
    fieldPath: ["showPageNumbers"],
    container: {
      left: -16,
      top: -8,
      width: 800,
      height: 136,
      radius,
      stroke: 0.5,
    },
  };
}
