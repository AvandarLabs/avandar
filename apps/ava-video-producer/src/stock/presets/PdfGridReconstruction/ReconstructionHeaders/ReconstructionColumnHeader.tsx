import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPdfGridSettledColumnX } from "../PdfGridTextGeometry";
import { usePdfGridWrappedSlot } from "../usePdfGridWrappedSlot";
import type { ReactNode } from "react";

type Props = {
  label: string;
  columnIndex: number;
  columnX: number;
  width: number;
  isResult: boolean;
};

/**
 * Renders one checked column header box and travelling label exclusively for
 * `ReconstructionHeaders`.
 */
export function ReconstructionColumnHeader({
  label,
  columnIndex,
  columnX,
  width,
  isResult,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const region = isResult ? "result" : "source";
  const settledX = getPdfGridSettledColumnX({
    isResult,
    columnIndex,
    columnWidth: width,
  });
  const slot = usePdfGridWrappedSlot(
    `grid.${region}.columnLabels.${columnIndex}`,
    columnX - settledX,
  );
  return (
    <g>
      <StockRect
        x={columnX}
        y={210}
        width={width}
        height={80}
        fill="none"
        stroke={tokens.color.line}
      />
      <LabelSlots
        labels={[[label, columnX + 8, 222, width - 16, 12, 4]]}
        slotContexts={[slot]}
      />
    </g>
  );
}
