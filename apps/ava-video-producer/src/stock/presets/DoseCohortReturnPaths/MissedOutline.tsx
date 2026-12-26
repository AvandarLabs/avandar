import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL, getColumnX } from "./cohortLayoutHelpers";
import type { ColumnCues } from "./getCohortSchedule";
import type { VisitState } from "./visitStateHelpers";
import type { ReactNode } from "react";

type Props = {
  participantId: string;
  visits: ReadonlyArray<{ id: string }>;
  states: readonly VisitState[];
  row: number;
  y: number;
  frame: number;
  accent: string;
  schedule: readonly ColumnCues[];
};

/** As wide as an arch, over the ground of the row. */
const BOX = { top: -16, height: 28 };
const MOST_STROKE = 2.5;
const FADE_FRAMES = 4;
/** An outline stays this long, also after the last row of a column. */
const LEAST_FRAMES = 8;

/** A short outline around each cell a person missed, as its mark is set. */
export function MissedOutline({
  participantId,
  visits,
  states,
  row,
  y,
  frame,
  accent,
  schedule,
}: Readonly<Props>): ReactNode {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { easing } = GraphicThemeHooks.useGraphicMotion().reveal;
  return visits.map(({ id }, visitIndex) => {
    const { rows, fraction } = schedule[visitIndex];
    const { arrival } = rows[row];
    const gone = Math.max(fraction.end, arrival + LEAST_FRAMES);
    if (states[visitIndex] !== "missed" || frame < arrival || frame >= gone) {
      return undefined;
    }
    const from = gone - FADE_FRAMES;
    return (
      <g
        key={id}
        data-missed-outline={participantId}
        data-outline-visit={id}
        opacity={1 - getSteadyProgress({ frame, from, to: gone, easing })}
      >
        <SteadyRect
          x={getColumnX(visitIndex) - CELL.reach}
          y={y + BOX.top}
          width={2 * CELL.reach}
          height={BOX.height}
          fill="none"
          stroke={accent}
          strokeWidth={Math.min(scales.stroke(stroke.default), MOST_STROKE)}
        />
      </g>
    );
  });
}
