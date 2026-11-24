import { StockRect } from "../../../primitives/StockRect";
import { QuarantinedRows } from "../QuarantinedRows/QuarantinedRows";
import { QuarantineGeometry } from "../QuarantineGeometry";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getQuarantineStateFromFrame } from "../getQuarantineStateFromFrame";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  slotIds: readonly string[];
  rows: ReturnType<typeof getQuarantineStateFromFrame>["rows"];
};
/** Frames the committed table rows beneath the read shutter. */
export function QuarantineTableFrame({
  tokens,
  scales,
  rows,
  slotIds,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <StockRect
        x={QuarantineGeometry.frame.x}
        y={QuarantineGeometry.frame.y}
        width={QuarantineGeometry.frame.width}
        height={QuarantineGeometry.frame.height}
        rx={scales.corner(tokens.corner.cell)}
        fill="none"
        stroke={tokens.color.line}
      />
      <QuarantinedRows
        rows={rows}
        x={QuarantineGeometry.tableX}
        slotIds={slotIds}
      />
    </>
  );
}
