import { Player } from "@remotion/player";
import { useMemo, type ReactNode } from "react";
import { getFontDependenciesFromFilm } from "../../../showcase/fontDependencies/getFontDependenciesFromFilm";
import { FontReadinessGate } from "../../../textMetrics/loading/FontReadinessGate";
import { HelperComposition } from "./HelperComposition";
import { useHelperFilmTheme } from "./useHelperFilmTheme";
import type { Film } from "../../../showcase/showcase.types";

type Props = {
  film: Extract<Film, { kind: "helper" }>;
};

/**
 * The Remotion player sizes itself through inline styles, so the full-width
 * fill has to be passed the same way; a class is overridden.
 */
const PLAYER_STYLE = { width: "100%" } as const;

/** True when the viewer asked the system for less motion. */
function _isReducedMotionPreferred(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/**
 * The live player for a helper preview: a looping Remotion player with
 * frame controls, autoplaying unless the viewer prefers reduced motion. It
 * draws in the theme the embedding Atlas page posts, else the film's theme.
 */
export function HelperPlayer({ film }: Readonly<Props>): ReactNode {
  const theme = useHelperFilmTheme(film);
  const dependencies = useMemo(() => {
    return getFontDependenciesFromFilm({ ...film, theme });
  }, [film, theme]);
  return (
    <div className="liveFilm">
      <FontReadinessGate
        assets={dependencies.assets}
        requestKey={dependencies.filmFontSignature}
      >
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
      </FontReadinessGate>
    </div>
  );
}
