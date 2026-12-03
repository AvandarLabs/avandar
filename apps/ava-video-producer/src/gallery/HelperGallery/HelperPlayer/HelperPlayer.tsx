import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  FilmThemeMessages,
  type FilmThemeAcknowledgement,
} from "../../../showcase/FilmThemeMessages/FilmThemeMessages";
import { getFontDependenciesFromFilm } from "../../../showcase/fontDependencies/getFontDependenciesFromFilm/getFontDependenciesFromFilm";
import { useDocumentFontReadiness } from "../../../textMetrics/loading/useDocumentFontReadiness";
import { HelperPlayerStage } from "./HelperPlayerStage";
import { useHelperFilmTheme } from "./useHelperFilmTheme";
import type { Film } from "../../../showcase/showcase.types";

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
  const { filmId, themeHash, requestKey, filmFontSignature, fontStatus } =
    options;
  const lastKeyRef = useRef<string | undefined>(undefined);
  const built = useMemo(() => {
    return _buildHelperAcknowledgement({
      filmId,
      themeHash,
      requestKey,
      filmFontSignature,
      fontStatus,
    });
  }, [filmId, themeHash, requestKey, filmFontSignature, fontStatus]);
  useEffect(
    function postHelperThemeAcknowledgement() {
      if (!built || lastKeyRef.current === built.key) {
        return;
      }
      lastKeyRef.current = built.key;
      window.parent.postMessage(built.message, location.origin);
    },
    [built],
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
      <HelperPlayerStage film={film} theme={theme} readiness={readiness} />
    </div>
  );
}
