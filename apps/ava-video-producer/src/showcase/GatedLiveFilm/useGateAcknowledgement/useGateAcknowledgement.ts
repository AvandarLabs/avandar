import { useEffect, useMemo, useRef } from "react";
import {
  FilmThemeMessages,
  type FilmThemeAcknowledgement,
} from "../../FilmThemeMessages/FilmThemeMessages";
import { postToParentGallery } from "../../postToParentGallery";
import type { FilmTextFitIssue } from "../../textFit/filmTextFit.types";

/** Inputs for posting gated live-film readiness and error acknowledgements. */
export type GateAcknowledgementOptions = {
  filmId: string;
  themeHash?: string;
  requestKey?: string;
  filmFontSignature: string;
  fitOk: boolean;
  fitIssues: FilmTextFitIssue[];
  fontStatus: "loading" | "ready" | "error";
  shouldPostToParent: boolean;
};

function _buildGateAcknowledgement(
  options: Readonly<GateAcknowledgementOptions>,
): { key: string; message: FilmThemeAcknowledgement } | undefined {
  const { filmId, themeHash, requestKey, filmFontSignature, fitOk } = options;
  if (!fitOk) {
    return {
      key: `fit-error:${requestKey ?? ""}:${themeHash ?? ""}:${filmFontSignature}`,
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
      key: `font-error:${requestKey ?? ""}:${themeHash ?? ""}:${filmFontSignature}`,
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

function useMemoizedGateAcknowledgement(
  options: Readonly<GateAcknowledgementOptions>,
): { key: string; message: FilmThemeAcknowledgement } | undefined {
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
  return useMemo(() => {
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
}

/**
 * Posts fit-error, font-error, or strict ready acknowledgements to the parent
 * gallery, deduplicating consecutive posts with the same acknowledgement key.
 */
export function useGateAcknowledgement(
  options: Readonly<GateAcknowledgementOptions>,
): void {
  const { shouldPostToParent } = options;
  const lastPostedKeyRef = useRef<string | undefined>(undefined);
  const built = useMemoizedGateAcknowledgement(options);
  useEffect(
    function postGateAcknowledgement() {
      const isDuplicate = !built || lastPostedKeyRef.current === built.key;
      if (!shouldPostToParent || isDuplicate) {
        return;
      }
      lastPostedKeyRef.current = built.key;
      postToParentGallery(built.message);
    },
    [shouldPostToParent, built],
  );
}
