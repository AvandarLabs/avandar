import { AbsoluteFill } from "remotion";
import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import {
  useVideoTheme,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { _FilmCaptions } from "./_FilmCaptions";
import { _OutgoingShotLayer } from "./_OutgoingShotLayer";
import { _ShotLayer } from "./_ShotLayer";
import { StoryFilmShared } from "./StoryFilmShared/StoryFilmShared";
import { type Props as StoryFilmSharedProps } from "./StoryFilmShared/StoryFilmShared.types";
import type { ReactNode } from "react";

type Props = StoryFilmSharedProps & { frame: number };
function _renderShotLayers({
  common,
  shot,
  previous,
  localFrame,
  layers,
}: Readonly<{
  common: Pick<Props, "productScene"> & { width: number; height: number };
  shot: ReturnType<typeof StoryFilmShared.getShotLayersAtFrame>["shot"];
  previous: ReturnType<typeof StoryFilmShared.getShotLayersAtFrame>["previous"];
  localFrame: number;
  layers: ReturnType<typeof StoryFilmShared.getShotLayersAtFrame>["layers"];
}>): ReactNode {
  return (
    <>
      {previous && layers.outgoing ? (
        <_OutgoingShotLayer
          {...common}
          shot={previous}
          layer={layers.outgoing}
        />
      ) : null}
      <_ShotLayer
        {...common}
        shot={shot}
        frame={localFrame}
        style={layers.incoming}
      />
    </>
  );
}

/**
 * Composes active shots, transitions, captions, and the loop fade for
 * `StoryFilmPicture`.
 */
export function FilmFrame(props: Readonly<Props>): ReactNode {
  const {
    plan,
    productScene,
    showCaptions = true,
    captionOptions,
    frame,
  } = props;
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
        {_renderShotLayers({
          ...state,
          common: { width: plan.width, height, productScene },
        })}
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
