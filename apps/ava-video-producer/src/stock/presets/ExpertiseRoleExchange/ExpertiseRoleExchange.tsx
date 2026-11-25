import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HANDOFF_CUE, SECOND_DEMONSTRATION_CUE } from "./exchangeTiming";
import { ExpertiseClosingSummary } from "./ExpertiseClosingSummary/ExpertiseClosingSummary";
import { ExpertiseParticipants } from "./ExpertiseParticipants";
import { ExpertiseRoleExchangeLabels } from "./ExpertiseRoleExchangeLabels/ExpertiseRoleExchangeLabels";
import { ExpertiseWorktable } from "./ExpertiseWorktable/ExpertiseWorktable";
import { getExpertiseRoleExchangeTextSlots } from "./getExpertiseRoleExchangeTextSlots/getExpertiseRoleExchangeTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExpertiseRoleExchange.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** The type of `TOPIC_FRAMES` used by ExpertiseRoleExchange. */
export type ExpertiseRoleExchangeTopicFramesValue = typeof TOPIC_FRAMES;

/** Frames the topic label takes to fade in. */
const TOPIC_FRAMES = 10;

const EXAMPLE_IDS = ["labels.example"] as const;

function _getToolXAtFrame(
  input: Readonly<Input>,
  frame: number,
  travelEasing: ReturnType<
    typeof GraphicThemeHooks.useGraphicMotion
  >["travel"]["easing"],
): number {
  const firstExpert = input.people.findIndex(
    propEq("id", input.topics[0].expertId),
  );
  const secondExpert = 1 - firstExpert;
  // The tool crosses for the whole handoff, cue to cue.
  const passage = Motion.ramp({
    frame,
    at: HANDOFF_CUE,
    dur: SECOND_DEMONSTRATION_CUE - HANDOFF_CUE,
    easing: travelEasing,
  });
  return Motion.mix({
    t: passage,
    from: firstExpert === 0 ? 380 : 580,
    to: secondExpert === 0 ? 380 : 580,
  });
}

/**
 * Frame-controlled reciprocal demonstrations keep each person's identity fixed.
 */
export function ExpertiseRoleExchange({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getExpertiseRoleExchangeTextSlots({ input, theme });
  const topicIndex = frame < HANDOFF_CUE ? 0 : 1;
  const toolX = _getToolXAtFrame(input, frame, motion.travel.easing);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={EXAMPLE_IDS} />
        <ExpertiseParticipants
          input={input}
          frame={frame}
          accent={accent}
          toolX={toolX}
        />
        <ExpertiseWorktable
          input={input}
          frame={frame}
          accent={accent}
          toolX={toolX}
        />
        <ExpertiseRoleExchangeLabels
          frame={frame}
          motion={motion}
          topicFrames={TOPIC_FRAMES}
          topicIndex={topicIndex}
        />
        <ExpertiseClosingSummary frame={frame} input={input} motion={motion} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
