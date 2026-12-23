import { TransitionSeries } from "@remotion/transitions";
import { Fragment } from "react";
import { Sequence } from "remotion";
import { useVideoTokens } from "../../videoTheme/videoThemeHelpers";
import { ContinuityBeatView } from "../ContinuityBeatView/ContinuityBeatView";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import { getOutlineExitDelay } from "../ContinuityToken/getOutlineExitDelay";
import { getContinuityBeatTransition } from "./getContinuityBeatTransition";
import type { ProductSceneRenderer } from "../../storyboard/StoryFilm/ShotView";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
import type { useContinuityScene } from "./useContinuityScene";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useContinuityScene>,
  "parentFrame" | "color" | "settings" | "morph" | "aperture"
> & {
  plan: ContinuityPlan;
  frame: number;
  productScene?: ProductSceneRenderer;
};
/**
 * The beat frame from which its title is gone, or undefined to keep it. It
 * counts back from the outgoing overlap, wherever a theme puts that.
 */
function _getTitleClearFrame({
  plan,
  index,
}: Readonly<{ plan: ContinuityPlan; index: number }>): number | undefined {
  const { titleClearBefore } = plan.beats[index];
  if (titleClearBefore === undefined) {
    return undefined;
  }
  const timeline = ContinuityTimeline.getContinuityTimeline(plan.beats);
  const { start, end } = timeline[index];
  const departsAt = timeline[index + 1]?.start ?? end;
  return departsAt - start - titleClearBefore;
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
                  titleClearAt={_getTitleClearFrame({ plan, index })}
                  productDelay={getOutlineExitDelay(beat)}
                />
              </TransitionSeries.Sequence>
            </Fragment>
          );
        })}
      </TransitionSeries>
    </Sequence>
  );
}
