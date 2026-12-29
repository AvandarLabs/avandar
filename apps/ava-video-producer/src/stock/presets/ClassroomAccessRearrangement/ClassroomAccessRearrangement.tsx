import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomFurniture } from "./ClassroomFurniture/ClassroomFurniture";
import { ClassroomLabels } from "./ClassroomLabels";
import { ClassroomLearner } from "./ClassroomLearner";
import { getLearnerPlaces } from "./classroomRoutes/getLearnerPlaces";
import { getLearnerRoutes } from "./classroomRoutes/getLearnerRoutes";
import { getClassroomSchedule } from "./getClassroomSchedule";
import { useClassroomType } from "./useClassroomType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

/** Inputs for ClassroomAccessRearrangement. */
type Props = GraphicProps & { input: Input };

/** The group keeps one pace, so that nobody closes up on the learner ahead. */
function _getSteadyPace(progress: number): number {
  return progress;
}

/**
 * The same learners reach the same activity because the room changed: the
 * furniture clears a lane, the floor opens, and then they go in.
 */
export function ClassroomAccessRearrangement({
  id,
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const type = useClassroomType(input);
  const schedule = getClassroomSchedule({
    motion,
    adaptations: input.adaptations,
  });
  const routes = getLearnerRoutes(input);
  const places = getLearnerPlaces({
    routes,
    stagger: motion.stagger.list,
    progress: getForwardProgress({
      frame,
      from: schedule.departure,
      to: schedule.arrival,
      easing: _getSteadyPace,
    }),
  });
  return (
    <g>
      <ClassroomFurniture
        {...{ id, input, frame, schedule, places, accent }}
        approach={routes[0].route}
      />
      <ClassroomLabels {...{ input, frame, schedule, type }} />
      {input.learners.map((learner, learnerIndex) => {
        return (
          <ClassroomLearner
            key={learner.id}
            {...{ learner, learnerIndex, accent }}
            place={places[learnerIndex]}
            type={type.number}
          />
        );
      })}
    </g>
  );
}
