import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useDocumentFontReadiness } from "../textMetrics/loading/useDocumentFontReadiness";
import {
  FilmThemeMessages,
  type FilmThemeAcknowledgement,
} from "./FilmThemeMessages/FilmThemeMessages";
import { getFontDependenciesFromFilm } from "./fontDependencies/getFontDependenciesFromFilm";
import { hasProductShotsInStoryboard } from "./fontDependencies/hostFontDependencyHelpers";
import { GatedFilmStatus } from "./GatedFilmStatus";
import { LiveFilm } from "./LiveFilm";
import { postToParentGallery } from "./postToParentGallery";
import { getFilmTextFitReport } from "./textFit/getFilmTextFitReport";
import type { FontReadinessState } from "../textMetrics/loading/fontReadiness.types";
import type { FontDependencies } from "../videoTheme/typographyDependencies.types";
import type { Film } from "./showcase.types";
import type {
  FilmTextFitIssue,
  FilmTextFitReport,
} from "./textFit/filmTextFit.types";
import type { PlayerRef } from "@remotion/player";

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

type ValidFrameSnapshot = {
  key: string;
  film: Film;
  previewFrames: number;
  captions: boolean;
};

type LastValidFrameOptions = {
  isReady: boolean;
  key: string;
  film: Film;
  previewFrames: number;
  captions: boolean;
};

type GateAcknowledgementOptions = {
  filmId: string;
  themeHash?: string;
  requestKey?: string;
  filmFontSignature: string;
  fitOk: boolean;
  fitIssues: FilmTextFitIssue[];
  fontStatus: "loading" | "ready" | "error";
  shouldPostToParent: boolean;
};

type GatedFilmReports = {
  effectiveFilm: Film;
  fontDependencies: FontDependencies;
  fitReport: FilmTextFitReport;
};

type GatedFilmReadiness = {
  fitReport: FilmTextFitReport;
  fontReadiness: FontReadinessState;
  isCurrentReady: boolean;
  rendered: ValidFrameSnapshot | undefined;
};

const EMPTY_FONT_ASSETS: FontDependencies["assets"] = [];

function _buildGateAcknowledgement(
  options: Readonly<GateAcknowledgementOptions>,
): { key: string; message: FilmThemeAcknowledgement } | undefined {
  const { filmId, themeHash, requestKey, filmFontSignature, fitOk } = options;
  if (!fitOk) {
    return {
      key: `fit-error:${requestKey ?? ""}:${filmFontSignature}`,
      message: FilmThemeMessages.makeFitErrorFromIssues({
        id: filmId,
        filmFontSignature,
        fitIssues: options.fitIssues,
        requestKey,
      }),
    };
  }
  if (options.fontStatus === "error") {
    return {
      key: `font-error:${requestKey ?? ""}:${filmFontSignature}`,
      message: FilmThemeMessages.makeFontLoadErrorFromMessage({
        id: filmId,
        filmFontSignature,
        requestKey,
      }),
    };
  }
  if (options.fontStatus === "ready" && themeHash !== undefined) {
    return {
      key: `ready:${requestKey ?? ""}:${themeHash}:${filmFontSignature}`,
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

function useGateAcknowledgement(
  options: Readonly<GateAcknowledgementOptions>,
): void {
  const {
    filmId,
    themeHash,
    requestKey,
    filmFontSignature,
    fitOk,
    fitIssues,
    fontStatus,
    shouldPostToParent,
  } = options;
  const lastPostedKeyRef = useRef<string | undefined>(undefined);
  const built = useMemo(() => {
    return _buildGateAcknowledgement({
      filmId,
      themeHash,
      requestKey,
      filmFontSignature,
      fitOk,
      fitIssues,
      fontStatus,
      shouldPostToParent,
    });
  }, [
    filmId,
    themeHash,
    requestKey,
    filmFontSignature,
    fitOk,
    fitIssues,
    fontStatus,
    shouldPostToParent,
  ]);
  useEffect(() => {
    const isDuplicate = !built || lastPostedKeyRef.current === built.key;
    if (!shouldPostToParent || isDuplicate) {
      return;
    }
    lastPostedKeyRef.current = built.key;
    postToParentGallery(built.message);
  }, [shouldPostToParent, built]);
}

function useLastValidFrame(
  options: Readonly<LastValidFrameOptions>,
): ValidFrameSnapshot | undefined {
  const [lastValid, setLastValid] = useState<ValidFrameSnapshot | undefined>();
  if (options.isReady && lastValid?.key !== options.key) {
    setLastValid({
      key: options.key,
      film: options.film,
      previewFrames: options.previewFrames,
      captions: options.captions,
    });
  }
  return options.isReady
    ? {
        key: options.key,
        film: options.film,
        previewFrames: options.previewFrames,
        captions: options.captions,
      }
    : lastValid;
}

function useGatedFilmReports(options: Readonly<Props>): GatedFilmReports {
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

function useGatedFilmReadiness(options: Readonly<Props>): GatedFilmReadiness {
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

/**
 * Preflights themed text fit and waits for verified local fonts before
 * acknowledging a draft or updating `LiveFilm`. Keeps the last valid frame
 * visible only with a clear stale-preview banner when a newer draft fails.
 */
export function GatedLiveFilm(props: Readonly<Props>): ReactNode {
  const { fitReport, fontReadiness, isCurrentReady, rendered } =
    useGatedFilmReadiness(props);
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
          player={props.player}
          previewFrames={rendered.previewFrames}
          captions={rendered.captions}
          speed={props.speed}
          loop={props.loop}
          autoPlay={props.autoPlay}
          initialFrame={props.initialFrame}
          onPlay={props.onPlay}
        />
      ) : null}
    </>
  );
}
