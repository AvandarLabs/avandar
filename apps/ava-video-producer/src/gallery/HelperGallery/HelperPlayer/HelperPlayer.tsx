import { Player } from "@remotion/player";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  FilmThemeMessages,
  type FilmThemeAcknowledgement,
} from "../../../showcase/FilmThemeMessages/FilmThemeMessages";
import { getFontDependenciesFromFilm } from "../../../showcase/fontDependencies/getFontDependenciesFromFilm";
import { useDocumentFontReadiness } from "../../../textMetrics/loading/useDocumentFontReadiness";
import { HelperComposition } from "./HelperComposition";
import { useHelperFilmTheme } from "./useHelperFilmTheme";
import type { Film } from "../../../showcase/showcase.types";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

type Props = {
  film: Extract<Film, { kind: "helper" }>;
};

type HelperAckOptions = {
  filmId: string;
  themeHash?: string;
  requestKey?: string;
  filmFontSignature: string;
  fontStatus: "loading" | "ready" | "error";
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

function _buildHelperAcknowledgement(
  options: Readonly<HelperAckOptions>,
): { key: string; message: FilmThemeAcknowledgement } | undefined {
  const { filmId, themeHash, requestKey, filmFontSignature, fontStatus } =
    options;
  const key = `${fontStatus}:${requestKey ?? ""}:${themeHash ?? ""}:${filmFontSignature}`;
  if (fontStatus === "error") {
    return {
      key,
      message: FilmThemeMessages.makeFontLoadErrorFromMessage({
        id: filmId,
        filmFontSignature,
        requestKey,
      }),
    };
  }
  if (fontStatus === "ready" && themeHash !== undefined) {
    return {
      key,
      message: FilmThemeMessages.makeReadyAcknowledgementFromTheme({
        id: filmId,
        hash: themeHash,
        filmFontSignature,
        requestKey,
      }),
    };
  }
  return undefined;
}

function useHelperThemeAcknowledgement(
  options: Readonly<HelperAckOptions>,
): void {
  const lastKeyRef = useRef<string | undefined>(undefined);
  const built = _buildHelperAcknowledgement(options);
  useEffect(() => {
    if (!built || lastKeyRef.current === built.key) {
      return;
    }
    lastKeyRef.current = built.key;
    window.parent.postMessage(built.message, location.origin);
  }, [built]);
}

function _renderHelperPlayerFallback(): ReactNode {
  return (
    <p className="liveError">
      Preview unavailable. Check the showcase terminal, then reload.
    </p>
  );
}

function _renderHelperPlayerBody(
  options: Readonly<{
    film: Extract<Film, { kind: "helper" }>;
    theme: VideoThemeSnapshot | undefined;
    readiness: ReturnType<typeof useDocumentFontReadiness>;
  }>,
): ReactNode {
  const { film, theme, readiness } = options;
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
      errorFallback={_renderHelperPlayerFallback}
    />
  );
}

/**
 * The live player for a helper preview: a looping Remotion player with
 * frame controls, autoplaying unless the viewer prefers reduced motion. It
 * acknowledges posted themes only after required local fonts are ready.
 */
export function HelperPlayer({ film }: Readonly<Props>): ReactNode {
  const { theme, themeHash, requestKey } = useHelperFilmTheme(film);
  const dependencies = useMemo(() => {
    return getFontDependenciesFromFilm({ ...film, theme });
  }, [film, theme]);
  const readiness = useDocumentFontReadiness({
    assets: dependencies.assets,
    requestKey: `${requestKey ?? ""}:${dependencies.filmFontSignature}`,
  });
  useHelperThemeAcknowledgement({
    filmId: film.id,
    themeHash,
    requestKey,
    filmFontSignature: dependencies.filmFontSignature,
    fontStatus: readiness.status,
  });
  return (
    <div className="liveFilm">
      {_renderHelperPlayerBody({ film, theme, readiness })}
    </div>
  );
}
