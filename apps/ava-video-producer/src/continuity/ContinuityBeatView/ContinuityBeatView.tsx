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
import type { ProductSceneRenderer } from "../../storyboard/StoryFilm/ShotView";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  beat: ContinuityBeat;
  accent: string;
  productScene?: ProductSceneRenderer;
};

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
}: Props): ReactNode {
  const frame = useCurrentFrame();
  const heading = useVideoProps({ name: "Heading", props: {} });
  const tokens = useVideoTokens();
  const motion = useVideoMotion();
  const showHeader =
    beat.content.kind !== "product" && beat.content.kind !== "composite";
  const headerStyle = Motion.enter({
    frame,
    at: 0,
    opts: {
      y: heading.entranceDistance,
      dur: motion.scale(heading.entranceDuration),
      easing: motion.curve(heading.entranceEasing),
    },
  });
  return (
    <div className={css.continuityBeatView} data-continuity-beat={beat.id}>
      {showHeader ? (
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
        content={beat.content}
        frame={frame}
        accent={accent}
        productScene={productScene}
      />
    </div>
  );
}
