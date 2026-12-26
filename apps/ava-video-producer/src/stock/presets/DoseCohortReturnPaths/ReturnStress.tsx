import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CellBracket } from "./CellBracket";
import {
  getMissedVisitBeforeReturn,
  type VisitState,
} from "./visitStateHelpers";
import type { ColumnCues } from "./getCohortSchedule";
import type { ReactNode } from "react";

type Props = {
  participantId: string;
  states: readonly VisitState[];
  row: number;
  y: number;
  frame: number;
  accent: string;
  schedule: readonly ColumnCues[];
};

const FADE_FRAMES = 4;
/** A bracket stays at least this long, also in a short column. */
const LEAST_FRAMES = 16;

/** While a person returns: a pair of brackets around the visit they missed
 * and the one they are back at. */
export function ReturnStress({
  participantId,
  states,
  row,
  y,
  frame,
  accent,
  schedule,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().reveal;
  return schedule.map(({ rows, end }, visitIndex) => {
    const { arrival } = rows[row];
    const from = getMissedVisitBeforeReturn({ states, visitIndex });
    const gone = Math.max(end, arrival + LEAST_FRAMES);
    if (from === undefined || frame <= arrival || frame >= gone) {
      return undefined;
    }
    const [shown, left] = [arrival, gone - FADE_FRAMES].map((start) => {
      const to = start + FADE_FRAMES;
      return getSteadyProgress({ frame, from: start, to, easing });
    });
    return (
      <g
        key={`${participantId} ${rows.length} ${end}`}
        data-return-bracket={participantId}
        opacity={shown - left}
      >
        <CellBracket to={visitIndex} {...{ from, y, accent }} />
      </g>
    );
  });
}
