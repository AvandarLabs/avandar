import { useVideoConfig } from "remotion";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { ContinuityHeading } from "../../ContinuityBeatView/ContinuityHeading";
import { hasBeatTitle } from "../../continuitySchema/validateBeatTitle";
import { getContinuityBeatTransition } from "../getContinuityBeatTransition";
import { getTitleClearFrame } from "../getTitleClearFrame";
import { ApertureRing } from "./ApertureRing";
import { WipeBand } from "./WipeBand";
import type {
  ContinuityBeat,
  ContinuityPlan,
} from "../../continuitySchema/continuitySchema";
import type { useContinuityScene } from "../useContinuityScene";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useContinuityScene>,
  "settings" | "morph" | "aperture"
> & {
  beat: ContinuityBeat;
  index: number;
  plan: ContinuityPlan;
  /** The incoming beat's frame, negative before its overlap starts. */
  beatFrame: number;
  /** Frames the two beats overlap. */
  overlap: number;
};
/** One beat's band, ring and title, on the clock of its incoming overlap. */
export function BeatHandoff({
  beat,
  index,
  plan,
  beatFrame,
  overlap,
  ...theme
}: Readonly<Props>): ReactNode {
  const { fps } = useVideoConfig();
  const { graphicInset } = useVideoTokens().layout.stage;
  if (beatFrame >= overlap) {
    return null;
  }
  const { timing, presentation } = getContinuityBeatTransition({
    ...{ beat, index, plan, graphicInset, ...theme },
  });
  const boundary = {
    props: presentation.props,
    progress: timing.getProgress({ frame: Math.max(0, beatFrame), fps }),
  };
  const isOverlapping = beatFrame >= 0;
  const { scope, band, focus } = beat.transition;
  return (
    <>
      {plan.cameraMotion && band && isOverlapping ? (
        <WipeBand band={band} progress={boundary.progress} />
      ) : null}
      {plan.cameraMotion && focus?.ring ? (
        <ApertureRing
          {...boundary}
          ring={focus.ring}
          beatFrame={beatFrame}
          outside={scope === "body" ? graphicInset : undefined}
        />
      ) : null}
      {scope === "body" && hasBeatTitle(beat) && isOverlapping ? (
        <ContinuityHeading
          beat={beat}
          frame={beatFrame}
          titleClearAt={getTitleClearFrame({ plan, index })}
        />
      ) : null}
    </>
  );
}
