import { useMemo } from "react";
import { hasProductShotsInStoryboard } from "../../storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard";
import { useDocumentFontReadiness } from "../../textMetrics/loading/useDocumentFontReadiness";
import { getFontDependenciesFromFilm } from "../fontDependencies/getFontDependenciesFromFilm/getFontDependenciesFromFilm";
import { getFilmTextFitReport } from "../textFit/getFilmTextFitReport";
import { useGateAcknowledgement } from "./useGateAcknowledgement/useGateAcknowledgement";
import {
  useLastValidFrame,
  type ValidFrameSnapshot,
} from "./useLastValidFrame";
import type { FontReadinessState } from "../../textMetrics/loading/fontReadiness.types";
import type { FontDependencies } from "../../videoTheme/typographyDependencies.types";
import type { Film } from "../showcase.types";
import type { FilmTextFitReport } from "../textFit/filmTextFit.types";

type GatedFilmReadinessOptions = {
  film: Film;
  previewFrames: number;
  captions: boolean;
  themeHash?: string;
  requestKey?: string;
  shouldPostToParent?: boolean;
};

/** Preflight fit report, font readiness, and retained valid snapshot. */
export type GatedFilmReadiness = {
  fitReport: FilmTextFitReport;
  fontReadiness: FontReadinessState;
  isCurrentReady: boolean;
  rendered: ValidFrameSnapshot | undefined;
};

const EMPTY_FONT_ASSETS: FontDependencies["assets"] = [];

function useGatedFilmReports(
  options: Readonly<
    Pick<
      GatedFilmReadinessOptions,
      "film" | "previewFrames" | "captions" | "requestKey"
    >
  >,
): {
  effectiveFilm: Film;
  fontDependencies: FontDependencies;
  fitReport: FilmTextFitReport;
} {
  const { film, previewFrames, captions, requestKey } = options;
  const effectiveFilm = useMemo(() => {
    return { ...film, frames: previewFrames, showCaptions: captions };
  }, [film, previewFrames, captions]);
  const fontDependencies = useMemo(() => {
    return getFontDependenciesFromFilm(effectiveFilm);
  }, [effectiveFilm]);
  const fitReport = useMemo(() => {
    return getFilmTextFitReport({
      film: effectiveFilm,
      revision: requestKey ?? fontDependencies.filmFontSignature,
    });
  }, [effectiveFilm, requestKey, fontDependencies.filmFontSignature]);
  return { effectiveFilm, fontDependencies, fitReport };
}

/**
 * Evaluates text-fit preflight, loads required local fonts, retains the last
 * valid snapshot across stale drafts, and posts parent acknowledgements.
 */
export function useGatedFilmReadiness(
  options: Readonly<GatedFilmReadinessOptions>,
): GatedFilmReadiness {
  const { film, previewFrames, captions, themeHash, requestKey } = options;
  const { effectiveFilm, fontDependencies, fitReport } =
    useGatedFilmReports(options);
  const fontReadiness = useDocumentFontReadiness({
    assets: fitReport.ok ? fontDependencies.assets : EMPTY_FONT_ASSETS,
    requestKey: `${requestKey ?? ""}:${fontDependencies.filmFontSignature}`,
    needsProductFonts:
      fitReport.ok &&
      Boolean(film.plan && hasProductShotsInStoryboard(film.plan)),
  });
  const isCurrentReady = fitReport.ok && fontReadiness.status === "ready";
  const validKey = `${requestKey ?? ""}:${themeHash ?? ""}:${fontDependencies.filmFontSignature}:${previewFrames}:${captions}`;
  const rendered = useLastValidFrame({
    isReady: isCurrentReady,
    key: validKey,
    film: effectiveFilm,
    previewFrames,
    captions,
  });
  useGateAcknowledgement({
    filmId: film.id,
    themeHash,
    requestKey,
    filmFontSignature: fontDependencies.filmFontSignature,
    fitOk: fitReport.ok,
    fitIssues: fitReport.issues,
    fontStatus: fontReadiness.status,
    shouldPostToParent: options.shouldPostToParent ?? false,
  });
  return { fitReport, fontReadiness, isCurrentReady, rendered };
}
