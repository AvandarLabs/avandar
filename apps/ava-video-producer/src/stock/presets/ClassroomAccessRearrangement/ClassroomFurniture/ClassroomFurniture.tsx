import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ActivityFloor } from "./ActivityFloor";
import { ApproachTrace } from "./ApproachTrace";
import { ClassroomBoard } from "./ClassroomBoard";
import { ClassroomDesks } from "./ClassroomDesks";
import { ClassroomTable } from "./ClassroomTable";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../ClassroomAccessRearrangement.schema";
import type { Route } from "../classroomRoutes/classroomRouteHelpers";
import type { Change, ClassroomSchedule } from "../getClassroomSchedule";
import type { ReactNode } from "react";

type Props = {
  /** Unique on the page. */
  id: string;
  input: Input;
  frame: number;
  schedule: ClassroomSchedule;
  /** The way of the learner the approach is shown for. */
  approach: Route;
  /** Where the learners are, in the order of the roster. */
  places: readonly Point[];
  accent: string;
};

/**
 * The room. Only the changes that were chosen happen, one after another. Once
 * all of them are complete the floor opens and the approach is drawn.
 */
export function ClassroomFurniture({
  id,
  input,
  frame,
  schedule: { changes, settled, opened },
  approach,
  places,
  accent,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const getProgress = (change: Change | undefined): number => {
    return change ? getSteadyProgress({ ...change, frame, easing }) : 0;
  };
  const entrance = getProgress({ from: settled, to: opened });
  const isTraced = input.showApproachTrace && frame >= settled;
  return (
    <g>
      <ActivityFloor progress={entrance} accent={accent} />
      {isTraced ? (
        <ApproachTrace
          id={`${id}-approach`}
          route={approach}
          progress={entrance}
          {...{ places, accent }}
        />
      ) : null}
      <ClassroomDesks
        progress={getProgress(changes["clear-approach"])}
        accent={accent}
      />
      <ClassroomTable
        isShared={changes["shared-table"] !== undefined}
        progress={getProgress(changes["shared-table"])}
        accent={accent}
      />
      <ClassroomBoard
        text={input.activity.boardText}
        hasLargePrint={changes["large-print-board"] !== undefined}
        progress={getProgress(changes["large-print-board"])}
        accent={accent}
      />
    </g>
  );
}
