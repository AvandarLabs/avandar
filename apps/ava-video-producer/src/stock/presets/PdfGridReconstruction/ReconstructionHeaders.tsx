import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PdfGridReconstruction.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  columnXs: number[];
  width: number;
  isResult: boolean;
};
/** Fixed readable headings travel with the reconstructed columns. */
export function ReconstructionHeaders({
  input,
  columnXs,
  width,
  isResult,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {" "}
      {input.grid.columnLabels.map((label, columnIndex) => {
        return (
          <g key={`column-${columnIndex}-${label}`}>
            <StockRect
              x={columnXs[columnIndex]}
              y={210}
              width={width}
              height={80}
              fill="none"
              stroke={tokens.color.line}
            />
            <LabelSlots
              fits={[
                {
                  slotId: `grid.${isResult ? "result" : "source"}.columns.${columnIndex}`,
                  fieldPath: ["grid", "columnLabels", columnIndex],
                  bounds: {
                    x: columnXs[columnIndex] + 0.5,
                    y: 210.5,
                    width: width - 1,
                    height: 79,
                  },
                },
              ]}
              labels={[
                [label, columnXs[columnIndex] + 8, 222, width - 16, 12, 4],
              ]}
            />
          </g>
        );
      })}
    </g>
  );
}
