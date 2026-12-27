import { Motion } from "../../../../motion";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QUARANTINE_LAYOUT } from "../InvalidTableQuarantine.constants";
import { QuarantineRowValue } from "../QuarantineRowValue";
import { StoppedAttemptLine } from "./StoppedAttemptLine";
import type { QuarantineState } from "../getQuarantineStateFromFrame";
import type { Input } from "../InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  attempt: Input["attempt"];
  state: Pick<QuarantineState, "isAttemptShown" | "attemptReach" | "opening">;
};

/**
 * The row the attempt would write, kept under the table with a dashed outline.
 * Its line runs to the row it names and is stopped outside the cover, so the
 * value never looks like one the table holds. It steps back together with the
 * attempt's mark.
 */
export function QuarantineAttemptedRow({
  id,
  attempt: { rowIndex, replacement },
  state: { isAttemptShown, attemptReach, opening },
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  if (!isAttemptShown) {
    return null;
  }
  const { row, attempt } = QUARANTINE_LAYOUT;
  const box = { ...attempt, width: row.width, height: row.height };
  return (
    <g
      data-attempted-row={rowIndex}
      data-raw-value={replacement}
      opacity={Motion.mix({ t: opening, from: 1, to: tokens.alpha.dimmed })}
    >
      <SteadyRect
        {...box}
        fill="none"
        stroke={tokens.color.highlight}
        strokeWidth={strokeWidth}
        strokeDasharray={atomic.dash.long.join(" ")}
      />
      <QuarantineRowValue
        value={replacement}
        box={box}
        y={box.y + row.baseline}
        isWithheld={false}
        fieldPath={["attempt", "replacement"]}
        slotId="attempt.replacement"
      />
      <StoppedAttemptLine id={id} rowIndex={rowIndex} reach={attemptReach} />
    </g>
  );
}
