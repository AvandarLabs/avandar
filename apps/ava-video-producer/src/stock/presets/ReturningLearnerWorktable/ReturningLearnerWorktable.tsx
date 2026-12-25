import { ReturnHeader } from "./ReturnHeader/ReturnHeader";
import { ReturningGroup } from "./ReturningGroup/ReturningGroup";
import { ReturningTeacher } from "./ReturningTeacher";
import { ReturnTables } from "./ReturnTables";
import { ReturnTasks } from "./ReturnTasks/ReturnTasks";
import { useReturnScene } from "./useReturnScene";
import { useReturnType } from "./useReturnType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A learner goes away with their earlier work and comes back with all of it.
 * Then a teacher lays down tasks, and each review points at the sheet it goes
 * back to.
 */
export function ReturningLearnerWorktable({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const scene = useReturnScene({
    frame,
    numTasks: input.returnActivities.length,
  });
  const type = useReturnType(input);
  return (
    <g>
      <ReturnHeader {...{ frame, accent, input, type }} stage={scene.stage} />
      <ReturnTables
        {...{ accent }}
        showPortfolioTrail={input.showPortfolioTrail}
      />
      <ReturningGroup {...{ accent, input, type }} way={scene.way} />
      <ReturnTasks {...{ frame, accent, input, type }} tasks={scene.tasks} />
      <ReturningTeacher
        name={input.people.teacher}
        hand={scene.hand}
        teacherX={scene.teacherX}
        type={type.label}
      />
    </g>
  );
}
