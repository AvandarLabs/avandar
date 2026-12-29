import { Player, type PlayerRef } from "@remotion/player";
import { FilmComposition } from "./FilmComposition/FilmComposition";
import { usePlayerPlayListener } from "./usePlayerPlayListener";
import type { Film } from "./showcase.types";
import type { ReactNode, RefObject } from "react";

type Props = {
  film: Film;
  player: RefObject<PlayerRef | null>;
  previewFrames: number;
  captions: boolean;
  speed: number;
  loop: boolean;
  autoPlay: boolean;
  initialFrame: number;
  onPlay?: () => void;
};

/**
 * The embedded Remotion player for a live film, with the gallery's transport
 * applied and play-listener registration tied to the mounted player instance.
 */
export function LiveFilm({
  film,
  player,
  previewFrames,
  captions,
  speed,
  loop,
  autoPlay,
  initialFrame,
  onPlay,
}: Readonly<Props>): ReactNode {
  usePlayerPlayListener({ player, onPlay });
  return (
    <Player
      ref={player}
      component={FilmComposition}
      inputProps={{
        film: { ...film, frames: previewFrames, showCaptions: captions },
      }}
      compositionWidth={film.width}
      compositionHeight={film.height}
      durationInFrames={previewFrames}
      fps={film.fps}
      controls
      loop={loop}
      playbackRate={speed}
      autoPlay={autoPlay}
      initialFrame={initialFrame}
      style={{ width: "100%" }}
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
