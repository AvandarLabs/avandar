import { useCurrentFrame } from "remotion";
import { Motion } from "../../motion";
import { StageTheme } from "../../scenes/StageTheme/StageTheme";
import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import {
  useVideoProps,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { ContinuityContent } from "../ContinuityContent/ContinuityContent";
import css from "./ContinuityBeatView.module.css";
import { getReleasedContentFromBeat } from "./getReleasedContentFromBeat";
import type { ProductSceneRenderer } from "../../storyboard/StoryFilm/ShotView";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  beat: ContinuityBeat;
  accent: string;
  productScene?: ProductSceneRenderer;
  /** Beat frame from which the title is gone. It stays when omitted. */
  titleClearAt?: number;
  /** Beat frames the product content waits before its own clock starts. */
  productDelay?: number;
};

/** The heading's entrance, and its exit when a clear frame is authored. */
function useHeadingStyle({
  frame,
  titleClearAt,
}: Readonly<{ frame: number; titleClearAt?: number }>): CSSProperties {
  const heading = useVideoProps({ name: "Heading", props: {} });
  const motion = useVideoMotion();
  const entrance = Motion.enter({
    frame,
    at: 0,
    opts: {
      y: heading.entranceDistance,
      dur: motion.scale(heading.entranceDuration),
      easing: motion.curve(heading.entranceEasing),
    },
  });
  if (titleClearAt === undefined) {
    return entrance;
  }
  const { duration, easing } = motion.depart;
  const cleared = motion.ramp(frame, titleClearAt - duration, duration, easing);
  return { ...entrance, opacity: Number(entrance.opacity) * (1 - cleared) };
}

function _getOptionalStageStyle(
  role: ReturnType<typeof useVideoTokens>["text"]["stage"]["heading"],
): CSSProperties | undefined {
  const style = StageTheme.getStageTextStyle({ role, fields: [] });
  return Object.keys(style).length ? style : undefined;
}

/** A single editorial or native-product beat in a continuity film. */
export function ContinuityBeatView({
  beat,
  accent,
  productScene,
  titleClearAt,
  productDelay = 0,
}: Readonly<Props>): ReactNode {
  const frame = useCurrentFrame();
  const tokens = useVideoTokens();
  const showsProduct =
    beat.content.kind === "product" || beat.content.kind === "composite";
  const headerStyle = useHeadingStyle({ frame, titleClearAt });
  return (
    <div className={css.continuityBeatView} data-continuity-beat={beat.id}>
      {!showsProduct ? (
        <header className={css.continuityBeatViewHeading} style={headerStyle}>
          <h1 style={_getOptionalStageStyle(tokens.text.stage.heading)}>
            {beat.title}
          </h1>
          <p style={_getOptionalStageStyle(tokens.text.stage.subtitle)}>
            {beat.subtitle}
          </p>
        </header>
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
