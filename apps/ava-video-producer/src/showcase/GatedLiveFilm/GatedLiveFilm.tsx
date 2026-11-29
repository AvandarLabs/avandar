import { GatedFilmStatus } from "../GatedFilmStatus";
import { LiveFilm } from "../LiveFilm";
import { useGatedFilmReadiness } from "./useGatedFilmReadiness";
import type { Film } from "../showcase.types";
import type { PlayerRef } from "@remotion/player";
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
  themeHash?: string;
  requestKey?: string;
  shouldPostToParent?: boolean;
  onPlay?: () => void;
};

/**
 * Preflights themed text fit and waits for verified local fonts before
 * acknowledging a draft or updating `LiveFilm`. Keeps the last valid frame
 * visible only with a clear stale-preview banner when a newer draft fails.
 */
export function GatedLiveFilm({
  film,
  player,
  previewFrames,
  captions,
  speed,
  loop,
  autoPlay,
  initialFrame,
  themeHash,
  requestKey,
  shouldPostToParent,
  onPlay,
}: Readonly<Props>): ReactNode {
  const { fitReport, fontReadiness, isCurrentReady, rendered } =
    useGatedFilmReadiness({
      film,
      previewFrames,
      captions,
      themeHash,
      requestKey,
      shouldPostToParent,
    });
  return (
    <>
      <GatedFilmStatus
        fitOk={fitReport.ok}
        item={fitReport.item}
        issues={fitReport.issues}
        fontStatus={fontReadiness.status}
        fontMessage={
          fontReadiness.status === "error" ? fontReadiness.message : undefined
        }
      />
      {!isCurrentReady && rendered ? (
        <p className="liveStaleBanner" role="status" data-stale-preview="true">
          Stale preview: showing the last valid frame until the current draft
          fits and its fonts finish loading.
        </p>
      ) : null}
      {rendered ? (
        <LiveFilm
          film={rendered.film}
          player={player}
          previewFrames={rendered.previewFrames}
          captions={rendered.captions}
          speed={speed}
          loop={loop}
          autoPlay={autoPlay}
          initialFrame={initialFrame}
          onPlay={onPlay}
        />
      ) : null}
    </>
  );
}
