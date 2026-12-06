import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./PdfGridReconstruction.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  columnXs: number[];
  width: number;
  isResult: boolean;
};

function _getColumnFit(
  isResult: boolean,
  columnIndex: number,
  x: number,
  width: number,
  hasCuratedFont: boolean,
): TextFitHint {
  return {
    slotId: `grid.${isResult ? "result" : "source"}.columns.${columnIndex}`,
    fieldPath: ["grid", "columnLabels", columnIndex],
    // Classic keeps the authored header width and line count.
    bounds: hasCuratedFont
      ? { x: x + 0.5, y: 210.5, width: width - 1, height: 79 }
      : undefined,
  };
}

/** Fixed readable headings travel with the reconstructed columns. */
export function ReconstructionHeaders({
  input,
  columnXs,
  width,
  isResult,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const hasCuratedFont =
    VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId].source === "curated";
  return (
    <g>
      {" "}
      {input.grid.columnLabels.map((label, columnIndex) => {
        const x = columnXs[columnIndex];
        return (
          <g key={`column-${columnIndex}-${label}`}>
            <StockRect
              x={x}
              y={210}
              width={width}
              height={80}
              fill="none"
              stroke={tokens.color.line}
            />
            <LabelSlots
              fits={[
                _getColumnFit(isResult, columnIndex, x, width, hasCuratedFont),
              ]}
              labels={[[label, x + 8, 222, width - 16, 12, 4]]}
            />
          </g>
        );
      })}
    </g>
  );
}
