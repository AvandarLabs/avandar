import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RETURN_CUES } from "../returnCues.constants";
import { TaskCard } from "./TaskCard";
import { TaskLabel } from "./TaskLabel";
import { TaskLeader } from "./TaskLeader";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReturnScene } from "../useReturnScene";
import type { ReturnType } from "../useReturnType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  input: Input;
  tasks: ReturnScene["tasks"];
  type: ReturnType;
};

/** The words of a task take this long to show, if there is time for it. */
const FADE = 10;

/** The tasks that have come so far. Their words wait for the table. */
export function ReturnTasks({
  frame,
  accent,
  input,
  tasks,
  type,
}: Readonly<Props>): ReactNode {
  const { activityLabels, returnActivities } = input;
  return tasks.map((place, index) => {
    const activity = returnActivities[index];
    const contact = RETURN_CUES.contacts[index];
    return (
      <g key={activity.id}>
        <CueFadeIn
          {...{ frame }}
          cue={contact}
          last={Math.min(contact + FADE, RETURN_CUES.settled)}
          step="reveal"
        >
          <TaskLeader {...{ index, input }} />
          <TaskLabel
            {...{ activity, index }}
            kindLabel={activityLabels[activity.kind]}
            type={type.label}
          />
        </CueFadeIn>
        <TaskCard
          {...{ ...place, accent, activity, index }}
          type={type.number}
        />
      </g>
    );
  });
}
