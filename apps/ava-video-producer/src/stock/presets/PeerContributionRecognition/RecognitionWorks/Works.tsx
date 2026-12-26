import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RECOGNITION_CUES } from "../getRecognitionSchedule";
import { Work } from "./Work";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/**
 * The one or two pieces of work. They stand there from the start, and their
 * titles and their maker come in one after the other.
 */
export function Works({ input, frame, accent }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { cue, last, step } = RECOGNITION_CUES.people;
  return input.contributions.map(({ id }, index) => {
    // The first one sets out on the cue itself, however many there are.
    const workCue =
      index === 0
        ? cue
        : getStepCue({
            cue,
            end: last,
            index,
            numSteps: input.contributions.length,
            needed: motion.reveal.duration,
            stagger: motion.stagger.list,
          });
    return (
      <g key={id} data-contribution-id={id}>
        <Work
          {...{ input, index, frame, accent }}
          cue={{ cue: workCue, last, step }}
        />
      </g>
    );
  });
}
