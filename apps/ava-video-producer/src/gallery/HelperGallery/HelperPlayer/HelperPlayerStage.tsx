import { Player } from "@remotion/player";
import { HelperComposition } from "./HelperComposition";
import type { Film } from "../../../showcase/showcase.types";
import type { FontReadinessState } from "../../../textMetrics/loading/fontReadiness.types";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { ReactNode } from "react";

type Props = {
  film: Extract<Film, { kind: "helper" }>;
  theme: VideoThemeSnapshot | undefined;
  readiness: FontReadinessState;
};

/**
 * The Remotion player sizes itself through inline styles, so the full-width
 * fill has to be passed the same way; a class is overridden.
 */
const PLAYER_STYLE = { width: "100%" } as const;

function _isReducedMotionPreferred(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/**
 * Renders font-load status or the looping Remotion player for a helper film.
 */
export function HelperPlayerStage(props: Readonly<Props>): ReactNode {
  const { film, theme, readiness } = props;
  if (readiness.status === "error") {
    return (
      <p className="liveError" role="alert">
        {readiness.message}
      </p>
    );
  }
  if (readiness.status !== "ready") {
    return (
      <p className="liveError" role="status" aria-busy="true">
        Loading local fonts...
      </p>
    );
  }
  return (
    <Player
      style={PLAYER_STYLE}
      component={HelperComposition}
      inputProps={{ helperId: film.helper, theme }}
      compositionWidth={film.width}
      compositionHeight={film.height}
      durationInFrames={film.frames}
      fps={film.fps}
      controls
      loop
      autoPlay={!_isReducedMotionPreferred()}
      clickToPlay={false}
      spaceKeyToPlayOrPause
      errorFallback={() => {
        return (
          <p className="liveError">
            Preview unavailable. Check the showcase terminal, then reload.
          </p>
        );
      }}
    />
  );
}
