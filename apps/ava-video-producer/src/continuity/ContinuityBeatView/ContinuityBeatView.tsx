import { useCurrentFrame } from "remotion";
import { ContinuityContent } from "../ContinuityContent/ContinuityContent";
import { BeatWords } from "./BeatWords/BeatWords";
import css from "./ContinuityBeatView.module.css";
import { ContinuityHeading } from "./ContinuityHeading/ContinuityHeading";
import type { ProductSceneRenderer } from "../../storyboard/StoryFilm/ShotView";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { BeatInk } from "./beatInkHelpers";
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
  /**
   * Beat frame from which the scene draws the title again, because the next
   * beat holds it. The beat draws it to its end when omitted.
   */
  titleLaneFrom?: number;
  /** When its words come and go. They keep to its layer when omitted. */
  ink?: BeatInk;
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
  titleLaneFrom = Infinity,
  ink,
  productDelay = 0,
}: Readonly<Props>): ReactNode {
  const frame = useCurrentFrame();
  const showsProduct =
    beat.content.kind === "product" || beat.content.kind === "composite";
  const heading =
    !showsProduct && frame >= titleLaneUntil && frame < titleLaneFrom ? (
      <BeatWords {...{ ink, frame }} words="everything">
        <ContinuityHeading {...{ beat, frame, titleClearAt }} />
      </BeatWords>
    ) : null;
  return (
    <div className={css.continuityBeatView} data-continuity-beat={beat.id}>
      {heading}
      <BeatWords
        {...{ ink, frame }}
        words={beat.content.kind === "stock" ? "labels" : "everything"}
      >
        <ContinuityContent
          content={beat.content}
          frame={showsProduct ? Math.max(0, frame - productDelay) : frame}
          accent={accent}
          productScene={productScene}
        />
      </BeatWords>
    </div>
  );
}
