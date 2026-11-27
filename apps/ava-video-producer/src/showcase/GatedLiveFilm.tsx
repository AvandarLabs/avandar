import { useMemo } from "react";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";
import { getFontDependenciesFromFilm } from "./fontDependencies/getFontDependenciesFromFilm";
import { hasProductShotsInStoryboard } from "./fontDependencies/hostFontDependencyHelpers";
import { LiveFilm } from "./LiveFilm";
import { FilmTextFitGate } from "./textFit/FilmTextFitGate";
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
 * Preflights themed text fit and waits for verified local fonts before
 * mounting `LiveFilm`, so browser playback never paints overflowing themed
 * text or fallback fonts.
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
    <FilmTextFitGate
      film={effectiveFilm}
      revision={fontDependencies.filmFontSignature}
    >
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
    </FilmTextFitGate>
  );
}
