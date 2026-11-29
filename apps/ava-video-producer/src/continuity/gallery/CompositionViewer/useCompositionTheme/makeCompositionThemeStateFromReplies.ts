import {
  ThemeExportState as ThemeExportStateModule,
  type ReceivedThemeAcknowledgement,
  type ThemeExportState,
} from "../ThemeExportState/ThemeExportState";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { PlayerReplies } from "./useCompositionTheme.types";

/**
 * The live player's theme export state, diagnostics, read tokens, and retry.
 */
export type CompositionThemeState = {
  exportState: ThemeExportState;
  usedTokens: string[];
  fitIssues: FilmTextFitIssue[];
  isPreviewStale: boolean;
  acknowledgedIdentity?: {
    hash: string;
    filmFontSignature?: string;
    requestKey?: string;
  };
  retry: () => void;
};

type MakeCompositionThemeStateOptions = {
  isScene: boolean;
  hasDraftIssues: boolean;
  expectedHash: string | undefined;
  expectedFilmFontSignature?: string;
  requestKey: string | undefined;
  isTimedOut: boolean;
  replies: PlayerReplies;
  retry: () => void;
};

function _buildAcknowledgedIdentityField(
  options: Readonly<{
    isReady: boolean;
    acknowledgement: Readonly<ReceivedThemeAcknowledgement> | undefined;
  }>,
): Pick<CompositionThemeState, "acknowledgedIdentity"> {
  const { isReady, acknowledgement } = options;
  if (!isReady || acknowledgement?.hash === undefined) {
    return {};
  }
  return {
    acknowledgedIdentity: {
      hash: acknowledgement.hash,
      filmFontSignature: acknowledgement.filmFontSignature,
      requestKey: acknowledgement.requestKey,
    },
  };
}

/**
 * Derives export readiness, active fit diagnostics, and stale-preview state
 * from revision-matched player replies via `ThemeExportState`, labeling
 * capability-invalid drafts stale whenever a prior valid preview frame exists.
 */
export function makeCompositionThemeStateFromReplies(
  options: Readonly<MakeCompositionThemeStateOptions>,
): CompositionThemeState {
  const { replies, requestKey, isScene, hasDraftIssues } = options;
  const acknowledgement = ThemeExportStateModule.getCurrentAcknowledgement({
    acknowledgement: replies.currentAcknowledgement,
    requestKey,
  });
  const exportState = ThemeExportStateModule.getThemeExportState({
    isScene,
    hasDraftIssues,
    expectedHash: options.expectedHash,
    expectedFilmFontSignature: options.expectedFilmFontSignature,
    expectedRequestKey: requestKey,
    requireStrictReadiness: true,
    acknowledgement,
    isTimedOut: options.isTimedOut,
  });
  const hasValidFrame = replies.lastValidRevision !== undefined;
  const isPreviewStale =
    !isScene &&
    hasValidFrame &&
    (hasDraftIssues || exportState.kind !== "ready");
  return {
    exportState,
    usedTokens: replies.paths,
    fitIssues: acknowledgement?.fitIssues ? [...acknowledgement.fitIssues] : [],
    isPreviewStale,
    ..._buildAcknowledgedIdentityField({
      isReady: exportState.kind === "ready",
      acknowledgement,
    }),
    retry: options.retry,
  };
}
