import { useCurrentFrame } from "remotion";
import { ContinuityContent } from "../ContinuityContent/ContinuityContent";
import css from "./ContinuityBeatView.module.css";
import { ContinuityHeading } from "./ContinuityHeading";
import { getReleasedContentFromBeat } from "./getReleasedContentFromBeat";
import type { ProductSceneRenderer } from "../../storyboard/StoryFilm/ShotView";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  beat: ContinuityBeat;
  accent: string;
  productScene?: ProductSceneRenderer;
  /** Beat frame from which the title is gone. It stays when omitted. */
  titleClearAt?: number;
  /**
   * Beat frame until which the scene draws the title, in a lane above the
   * transition. The beat draws it itself from then on, or always when omitted.
   */
  titleLaneUntil?: number;
  /** Beat frames the product content waits before its own clock starts. */
  productDelay?: number;
};

/** A single editorial or native-product beat in a continuity film. */
export function ContinuityBeatView({
  beat,
  accent,
  productScene,
  titleClearAt,
  titleLaneUntil = 0,
  productDelay = 0,
}: Readonly<Props>): ReactNode {
  const frame = useCurrentFrame();
  const showsProduct =
    beat.content.kind === "product" || beat.content.kind === "composite";
  return (
    <div className={css.continuityBeatView} data-continuity-beat={beat.id}>
      {!showsProduct && frame >= titleLaneUntil ? (
        <ContinuityHeading {...{ beat, frame, titleClearAt }} />
      ) : null}
      <ContinuityContent
        content={getReleasedContentFromBeat(beat)}
        frame={showsProduct ? Math.max(0, frame - productDelay) : frame}
        accent={accent}
        productScene={productScene}
      />
    </div>
  );
}
