import { useVideoConfig } from "remotion";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { ContinuityHeading } from "../../ContinuityBeatView/ContinuityHeading/ContinuityHeading";
import { hasBeatTitle } from "../../continuitySchema/beatTitleHelpers";
import { getApertureSubject } from "../getApertureSubject/getApertureSubject";
import { getContinuityBeatTransition } from "../getContinuityBeatTransition";
import { getTitleClearFrame } from "../getTitleClearFrame";
import { ApertureRing } from "./ApertureRing/ApertureRing";
import { WipeBand } from "./WipeBand/WipeBand";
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
  const drawn = { index, plan, graphicInset, ...theme };
  const { timing, presentation } = getContinuityBeatTransition({
    beat,
    ...drawn,
  });
  const progress = timing.getProgress({ frame: Math.max(0, beatFrame), fps });
  const { scope, band } = beat.transition;
  const isOverlapping = beatFrame >= 0;
  const ring = getApertureSubject(drawn)?.ring;
  return (
    <>
      {plan.cameraMotion && band && isOverlapping ? (
        <WipeBand band={band} progress={progress} />
      ) : null}
      {plan.cameraMotion && ring ? (
        <ApertureRing
          props={presentation.props}
          {...{ progress, ring }}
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
