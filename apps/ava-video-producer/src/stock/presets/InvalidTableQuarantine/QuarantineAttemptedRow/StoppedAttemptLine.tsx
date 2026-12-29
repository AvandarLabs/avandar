import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QUARANTINE_LAYOUT } from "../InvalidTableQuarantine.constants";
import { AttemptLineMask } from "./AttemptLineMask";
import type { ReactNode } from "react";

type Props = {
  /** Unique on the page. */
  id: string;
  /** The row of the table the line runs to. */
  rowIndex: number;
  /** How much of the line is drawn, from 0 to 1 where it is stopped. */
  reach: number;
};

/** How far left of the table the line climbs. */
const CLIMB_X = 56;
/** Where the line is stopped, clear of the frame of the table. */
const STOP = { x: 86, height: 30 };

/** The line to a row of the table, and the bar it is stopped at. */
function _getPathsFromRowIndex(rowIndex: number) {
  const { row, attempt } = QUARANTINE_LAYOUT;
  const fromY = attempt.y + row.height / 2;
  const toY = row.firstY + rowIndex * row.step + row.height / 2;
  return {
    line: `M${attempt.x} ${fromY} H${CLIMB_X} V${toY} H${STOP.x}`,
    stop: `M${STOP.x} ${toY - STOP.height / 2} v${STOP.height}`,
  };
}

/**
 * The line from the attempted row to the row it names. It ends at a bar
 * outside the cover, which shows on the frame the line arrives.
 */
export function StoppedAttemptLine({
  id,
  rowIndex,
  reach,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const lineWidth = useCappedStroke("default");
  const stopWidth = useCappedStroke("emphasis");
  const paths = _getPathsFromRowIndex(rowIndex);
  const maskId = `${id}-attempt-line`;
  const ink = { profile: sketch.shape, fill: "none", stroke: color.highlight };
  return (
    <>
      <AttemptLineMask id={maskId} path={paths.line} reach={reach} />
      <g mask={`url(#${maskId})`} data-attempt-line={rowIndex}>
        <SteadyShape
          {...ink}
          shape={{ kind: "path", d: paths.line }}
          strokeWidth={lineWidth}
          strokeDasharray={atomic.dash.long.join(" ")}
        />
      </g>
      {reach === 1 ? (
        <g data-attempt-stop="true">
          <SteadyShape
            {...ink}
            shape={{ kind: "path", d: paths.stop }}
            strokeWidth={stopWidth}
          />
        </g>
      ) : null}
    </>
  );
}
