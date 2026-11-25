import { Motion } from "../../../../motion";
import { DEMONSTRATE_CUE } from "../exchangeTiming";
import { ExpertiseCheckedText } from "../ExpertiseCheckedText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  ExpertiseRoleExchange,
  ExpertiseRoleExchangeTopicFramesValue,
} from "../ExpertiseRoleExchange";
import type { ReactNode } from "react";

type Props = {
  frame: Parameters<typeof ExpertiseRoleExchange>[0]["frame"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  topicFrames: ExpertiseRoleExchangeTopicFramesValue;
  topicIndex: 0 | 1;
};

/** Renders the labels with authored geometry. */
export function ExpertiseRoleExchangeLabels({
  frame,
  motion,
  topicFrames,
  topicIndex,
}: Readonly<Props>): ReactNode {
  return (
    <g
      opacity={Motion.ramp({
        frame,
        at: DEMONSTRATE_CUE,
        dur: motion.scale(topicFrames),
        easing: motion.reveal.easing,
      })}
    >
      <g>
        <ExpertiseCheckedText slotId={`topics.${topicIndex}.active`} />
      </g>
    </g>
  );
}
