import { AbsoluteFill } from "remotion";
import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import {
  useVideoTheme,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { _FilmCaptions } from "./_FilmCaptions";
import { _ShotLayers } from "./_ShotLayers";
import { StoryFilmShared } from "./StoryFilmShared/StoryFilmShared";
import { type Props as StoryFilmSharedProps } from "./StoryFilmShared/StoryFilmShared.types";
import type { ReactNode } from "react";

type Props = StoryFilmSharedProps & { frame: number };

/**
 * Composes active shots, transitions, captions, and the loop fade for
 * `StoryFilmPicture`.
 */
export function FilmFrame({
  plan,
  productScene,
  showCaptions = true,
  captionOptions,
  frame,
}: Readonly<Props>): ReactNode {
  const theme = useVideoTheme();
  const motion = useVideoMotion();
  const tokens = useVideoTokens();
  const state = StoryFilmShared.getShotLayersAtFrame({ plan, frame, motion });
  const loopOut = StoryFilmShared.getLoopOutOpacity({ plan, frame, motion });
  const height = StoryFilmShared.getSceneHeight(plan, {
    theme,
    ...captionOptions,
  });
  return (
    <AbsoluteFill style={{ background: tokens.color.scene.ground }}>
      <AbsoluteFill style={{ opacity: loopOut }}>
        <_ShotLayers
          {...state}
          common={{ width: plan.width, height, productScene }}
        />
        {plan.captions && showCaptions ? (
          <_FilmCaptions
            plan={plan}
            frame={frame}
            captionOptions={captionOptions}
          />
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
