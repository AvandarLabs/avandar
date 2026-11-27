import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useDocumentFontReadiness } from "../textMetrics/loading/useDocumentFontReadiness";
import { FontFitStatus } from "../videoThemeEditor/fontFitStatus";
import {
  FilmThemeMessages,
  type FilmThemeAcknowledgement,
} from "./FilmThemeMessages/FilmThemeMessages";
import { getFontDependenciesFromFilm } from "./fontDependencies/getFontDependenciesFromFilm";
import { hasProductShotsInStoryboard } from "./fontDependencies/hostFontDependencyHelpers";
import { LiveFilm } from "./LiveFilm";
import { postToParentGallery } from "./postToParentGallery";
import { getFilmTextFitReport } from "./textFit/getFilmTextFitReport";
import type { Film } from "./showcase.types";
import type { FilmTextFitIssue } from "./textFit/filmTextFit.types";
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

type GateAcknowledgementOptions = {
  filmId: string;
  themeHash?: string;
  requestKey?: string;
  filmFontSignature: string;
  fitOk: boolean;
  fitIssues: readonly FilmTextFitIssue[];
  fontStatus: "loading" | "ready" | "error";
  shouldPostToParent: boolean;
};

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
  const lastPostedKeyRef = useRef<string | undefined>(undefined);
  const built = _buildGateAcknowledgement(options);
  const { shouldPostToParent } = options;
  useEffect(() => {
    const isDuplicate = !built || lastPostedKeyRef.current === built.key;
    if (!shouldPostToParent || isDuplicate) {
      return;
    }
    lastPostedKeyRef.current = built.key;
    postToParentGallery(built.message);
  }, [shouldPostToParent, built]);
}

function _renderFitDiagnosticAlert(
  options: Readonly<{ item: string; issues: readonly FilmTextFitIssue[] }>,
): ReactNode {
  const primary = options.issues[0];
  const formatted = primary
    ? FontFitStatus.formatFitDiagnostic(primary)
    : undefined;
  return (
    <div
      role="alert"
      className="liveFitDiagnostics"
      data-text-fit-error="true"
      data-text-fit-item={primary?.item ?? options.item}
      data-text-fit-field={primary?.field ?? ""}
      data-text-fit-slot={primary?.slotId ?? ""}
      data-text-fit-token={primary?.tokenPath ?? ""}
    >
      <strong>
        {formatted
          ? `Text fit error in ${formatted.item} (${formatted.field} · ${formatted.slotId})`
          : "Themed text cannot fit in the selected composition."}
      </strong>
      {formatted ? (
        <span>
          {`Face: ${formatted.face}. ${formatted.detail}. ${formatted.message}`}
        </span>
      ) : null}
    </div>
  );
}

function _renderGateStatus(
  options: Readonly<{
    fitOk: boolean;
    item: string;
    issues: readonly FilmTextFitIssue[];
    fontStatus: "loading" | "ready" | "error";
    fontMessage?: string;
  }>,
): ReactNode {
  if (!options.fitOk) {
    return _renderFitDiagnosticAlert({
      item: options.item,
      issues: options.issues,
    });
  }
  if (options.fontStatus === "error") {
    return (
      <p className="liveError" role="alert">
        {options.fontMessage}
      </p>
    );
  }
  if (options.fontStatus === "loading") {
    return (
      <p className="liveError" role="status" aria-busy="true">
        Loading local fonts...
      </p>
    );
  }
  return null;
}

function useLastValidFrame(
  options: Readonly<{
    isReady: boolean;
    key: string;
    film: Film;
    previewFrames: number;
    captions: boolean;
  }>,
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

function useGatedFilmReports(options: Readonly<Props>) {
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

function useGatedFilmReadiness(options: Readonly<Props>) {
  const { film, previewFrames, captions, themeHash, requestKey } = options;
  const { effectiveFilm, fontDependencies, fitReport } =
    useGatedFilmReports(options);
  const fontReadiness = useDocumentFontReadiness({
    assets: fitReport.ok ? fontDependencies.assets : [],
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
      {_renderGateStatus({
        fitOk: fitReport.ok,
        item: fitReport.item,
        issues: fitReport.issues,
        fontStatus: fontReadiness.status,
        fontMessage:
          fontReadiness.status === "error" ? fontReadiness.message : undefined,
      })}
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
