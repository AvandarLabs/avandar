import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWayPoint } from "./getWayPoint";
import { RETURN_PLACES } from "./returnPlaces.constants";
import type { ReactNode } from "react";

type Props = { accent: string; showPortfolioTrail: boolean };

const { learner, tables, task, way } = RETURN_PLACES;
const LINES = [tables.desk, tables.side].flatMap(({ left, right }) => {
  return [`M${left} ${tables.footY} V${tables.y} H${right} V${tables.footY}`];
});
const TASK_TABLE = `M${tables.desk.left} ${task.tableY} H${tables.desk.right}`;
/** The trail runs under the learner's name, in the gap between the tables. */
const TRAIL = { below: 18, from: 330, to: 640, numSteps: 24 };

/** The way of the sheets as a line of short steps. */
function _getTrailPath(): string {
  return Array.from({ length: TRAIL.numSteps + 1 }, (_, step) => {
    const x = TRAIL.from + ((TRAIL.to - TRAIL.from) * step) / TRAIL.numSteps;
    const { y } = getWayPoint((x - learner.x) / way.length);
    return `${step === 0 ? "M" : "L"}${x} ${learner.y - TRAIL.below + y}`;
  }).join(" ");
}

/** The desk with the place for tasks, the side table and the way between. */
export function ReturnTables({
  accent,
  showPortfolioTrail,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const stroke = useHolderLine();
  const trailWidth = useCappedStroke("hairline");
  return (
    <>
      {[...LINES, TASK_TABLE].map((d) => {
        return (
          <g key={d} data-table>
            <SteadyShape
              shape={{ kind: "path", d }}
              profile={sketch.shape}
              {...{ stroke, strokeWidth }}
            />
          </g>
        );
      })}
      {showPortfolioTrail ? (
        <g data-portfolio-trail="true" opacity={alpha.guide}>
          <SteadyShape
            shape={{ kind: "path", d: _getTrailPath() }}
            profile={sketch.shape}
            stroke={accent}
            strokeWidth={trailWidth}
            strokeDasharray={atomic.dash.trail.join(" ")}
          />
        </g>
      ) : undefined}
    </>
  );
}
