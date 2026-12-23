import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QUARANTINE_LAYOUT } from "../InvalidTableQuarantine.constants";
import { QuarantinedRows } from "../QuarantinedRows";
import { QuarantineIncomingSheet } from "../QuarantineIncomingSheet/QuarantineIncomingSheet";
import type { QuarantineState } from "../getQuarantineStateFromFrame";
import type { Input } from "../InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

/** Room beside a row for its own outline, drawn by hand or not. */
const ROW_OUTLINE = 2;

type Props = {
  id: string;
  input: Input;
  state: Pick<
    QuarantineState,
    | "rows"
    | "isAttemptShown"
    | "staging"
    | "isCommitted"
    | "cover"
    | "isReadable"
  >;
};

/** The part of the rows below the shutter's edge. */
function _UncoveredRowsClip({
  id,
  cover,
}: Readonly<{ id: string; cover: number }>): ReactNode {
  const { x, y, width, height } = QUARANTINE_LAYOUT.rows;
  return (
    <clipPath id={id}>
      <rect
        x={x - ROW_OUTLINE}
        y={y + height * cover}
        width={width + 2 * ROW_OUTLINE}
        height={height * (1 - cover)}
      />
    </clipPath>
  );
}

/**
 * The table with everything its rows are drawn in. No row, committed or on
 * its way in, is painted where the shutter is, and none shows its value while
 * reads are blocked.
 */
export function QuarantineTableFrame({
  id,
  input,
  state,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const clipId = `${id}-table-rows`;
  return (
    <>
      <SteadyRect
        x={100}
        y={146}
        width={540}
        height={324}
        rx={scales.corner(tokens.corner.cell)}
        fill="none"
        stroke={tokens.color.line}
      />
      <_UncoveredRowsClip id={clipId} cover={state.cover} />
      <g clipPath={`url(#${clipId})`} data-table-contents="true">
        <QuarantinedRows
          rows={state.rows}
          x={QUARANTINE_LAYOUT.rows.x}
          isReplaced={state.isCommitted}
          isWithheld={!state.isReadable}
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
