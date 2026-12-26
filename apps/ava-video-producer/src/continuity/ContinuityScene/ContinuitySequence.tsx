import { TransitionSeries } from "@remotion/transitions";
import { Fragment } from "react";
import { Sequence } from "remotion";
import { useVideoTokens } from "../../videoTheme/videoThemeHelpers";
import { getBeatInk } from "../ContinuityBeatView/beatInkHelpers";
import { ContinuityBeatView } from "../ContinuityBeatView/ContinuityBeatView";
import { getOutlineExitDelay } from "../ContinuityToken/getOutlineExitDelay";
import { getContinuityBeatTransition } from "./getContinuityBeatTransition";
import { getTitleClearFrame } from "./getTitleClearFrame";
import { getTitleLaneEnd } from "./getTitleLaneEnd";
import { getTitleLaneStart } from "./getTitleLaneStart";
import type { ProductSceneRenderer } from "../../storyboard/StoryFilm/ShotView";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
import type { useContinuityScene } from "./useContinuityScene";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useContinuityScene>,
  "parentFrame" | "color" | "settings" | "morph" | "aperture"
> & {
  plan: ContinuityPlan;
  frame: number;
  productScene?: ProductSceneRenderer;
};
type BeatTiming = Pick<
  ComponentProps<typeof ContinuityBeatView>,
  "titleClearAt" | "titleLaneUntil" | "titleLaneFrom" | "ink" | "productDelay"
>;

/** When a beat's title, words and product come and go around its overlaps. */
function _getBeatTiming({
  plan,
  index,
}: Readonly<{ plan: ContinuityPlan; index: number }>): BeatTiming {
  const beat = plan.beats[index];
  return {
    titleClearAt: getTitleClearFrame({ plan, index }),
    titleLaneUntil: index > 0 ? getTitleLaneEnd(beat) : 0,
    titleLaneFrom: getTitleLaneStart({ plan, index }),
    ink: getBeatInk({ plan, index }),
    productDelay: getOutlineExitDelay(beat),
  };
}

/**
 * Sequence overlapping beats while retaining their authored transition keys.
 */
export function ContinuitySequence({
  plan,
  frame,
  productScene,
  parentFrame,
  color,
  ...theme
}: Readonly<Props>): ReactNode {
  const { graphicInset } = useVideoTokens().layout.stage;
  return (
    <Sequence from={parentFrame - frame}>
      <TransitionSeries>
        {plan.beats.map((beat, index) => {
          return (
            <Fragment key={beat.id}>
              {index > 0 && beat.transition.frames > 0 ? (
                <TransitionSeries.Transition
                  {...getContinuityBeatTransition({
                    beat,
                    index,
                    plan,
                    graphicInset,
                    ...theme,
                  })}
                />
              ) : null}
              <TransitionSeries.Sequence
                durationInFrames={beat.duration}
                name={beat.id}
              >
                <ContinuityBeatView
                  {...{ beat, productScene }}
                  accent={color.accent}
                  {..._getBeatTiming({ plan, index })}
                />
              </TransitionSeries.Sequence>
            </Fragment>
          );
        })}
      </TransitionSeries>
    </Sequence>
  );
}
