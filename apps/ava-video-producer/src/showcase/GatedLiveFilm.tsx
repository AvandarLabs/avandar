import { useMemo } from "react";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";
import { getFontDependenciesFromFilm } from "./fontDependencies/getFontDependenciesFromFilm";
import { hasProductShotsInStoryboard } from "./fontDependencies/hostFontDependencyHelpers";
import { LiveFilm } from "./LiveFilm";
import type { Film } from "./showcase.types";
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
  onPlay?: () => void;
};

/**
 * Waits for the film's verified local fonts before mounting `LiveFilm`, so
 * browser playback never paints its first accepted frame with fallback fonts.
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
  onPlay,
}: Readonly<Props>): ReactNode {
  const effectiveFilm = useMemo(() => {
    return { ...film, frames: previewFrames, showCaptions: captions };
  }, [film, previewFrames, captions]);
  const fontDependencies = useMemo(() => {
    return getFontDependenciesFromFilm(effectiveFilm);
  }, [effectiveFilm]);
  return (
    <FontReadinessGate
      assets={fontDependencies.assets}
      requestKey={fontDependencies.filmFontSignature}
      needsProductFonts={Boolean(
        film.plan && hasProductShotsInStoryboard(film.plan),
      )}
    >
      <LiveFilm
        film={effectiveFilm}
        player={player}
        previewFrames={previewFrames}
        captions={captions}
        speed={speed}
        loop={loop}
        autoPlay={autoPlay}
        initialFrame={initialFrame}
        onPlay={onPlay}
      />
    </FontReadinessGate>
  );
}
