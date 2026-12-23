import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QUARANTINE_LAYOUT } from "../InvalidTableQuarantine.constants";
import { QuarantinedRows } from "../QuarantinedRows";
import { QuarantineIncomingSheet } from "../QuarantineIncomingSheet/QuarantineIncomingSheet";
import type { QuarantineState } from "../getQuarantineStateFromFrame";
import type { Input } from "../InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

/** Half of a row's outline, which is drawn on the edge of the row. */
const ROW_OUTLINE = 0.5;

type Props = {
  id: string;
  input: Input;
  state: Pick<
    QuarantineState,
    "rows" | "isAttemptShown" | "staging" | "isCommitted"
  >;
};

/**
 * The table with everything its rows are drawn in. No row, committed or on
 * its way in, is painted past the part the shutter covers.
 */
export function QuarantineTableFrame({
  id,
  input,
  state,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, width, height } = QUARANTINE_LAYOUT.rows;
  const clipId = `${id}-table-rows`;
  return (
    <>
      <StockRect
        x={100}
        y={146}
        width={540}
        height={324}
        rx={scales.corner(tokens.corner.cell)}
        fill="none"
        stroke={tokens.color.line}
      />
      <clipPath id={clipId}>
        <rect
          x={x - ROW_OUTLINE}
          y={y - ROW_OUTLINE}
          width={width + 2 * ROW_OUTLINE}
          height={height + 2 * ROW_OUTLINE}
        />
      </clipPath>
      <g clipPath={`url(#${clipId})`} data-table-contents="true">
        <QuarantinedRows
          rows={state.rows}
          x={x}
          isReplaced={state.isCommitted}
          attemptedRowIndex={
            state.isAttemptShown ? input.attempt.rowIndex : undefined
          }
        />
        <QuarantineIncomingSheet
          rows={input.reload.rows}
          staging={state.staging}
        />
      </g>
    </>
  );
}
