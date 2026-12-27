import { PracticeSteps } from "./PracticeSteps/PracticeSteps";
import { Companion } from "./RehearsalPeople/Companion";
import { Learner } from "./RehearsalPeople/Learner";
import { PeopleNames } from "./RehearsalWords/PeopleNames";
import { RehearsalWords } from "./RehearsalWords/RehearsalWords";
import { SchoolHallway } from "./SchoolHallway/SchoolHallway";
import { useRehearsalScene } from "./useRehearsalScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchoolTransitionRehearsal.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A learner rehearses two stops in a school: they open the locker, and then
 * walk to the classroom, with their companion as near as they chose.
 */
export function SchoolTransitionRehearsal({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const scene = useRehearsalScene({ frame, input });
  return (
    <g>
      <SchoolHallway {...{ input, scene, accent }} />
      <RehearsalWords
        input={input}
        isChoiceResolved={scene.isChoiceResolved}
        accent={accent}
      />
      {input.showPracticeStrip ? (
        <PracticeSteps
          stops={input.stops}
          steps={scene.steps}
          accent={accent}
        />
      ) : undefined}
      <Companion
        companionX={scene.companionX}
        supportHand={scene.supportHand}
      />
      <Learner
        learnerX={scene.learnerX}
        lockerHand={scene.lockerHand}
        accent={accent}
      />
      <PeopleNames
        people={input.people}
        learnerX={scene.learnerX}
        companionX={scene.companionX}
      />
    </g>
  );
}
