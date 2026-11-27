import { FontFitStatus } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import {
  ThemeExportState as ThemeExportStateModule,
  type ThemeExportState,
} from "../ThemeExportState/ThemeExportState";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { PlayerReplies } from "./useCompositionTheme.types";

type AcknowledgedCompositionTheme = {
  hash: string;
  filmFontSignature?: string;
  requestKey?: string;
};

/**
 * The live player's theme export state, diagnostics, read tokens, and retry.
 */
export type CompositionThemeState = {
  exportState: ThemeExportState;
  usedTokens: string[];
  fitIssues: FilmTextFitIssue[];
  isPreviewStale: boolean;
  acknowledgedIdentity?: AcknowledgedCompositionTheme;
  retry: () => void;
};

type BuildCompositionThemeStateOptions = {
  isScene: boolean;
  hasDraftIssues: boolean;
  expectedHash: string | undefined;
  expectedFilmFontSignature?: string;
  requestKey: string | undefined;
  isTimedOut: boolean;
  replies: PlayerReplies;
  retry: () => void;
};

type RequestRevisionState = {
  triggerKey: string;
  revision: number;
};

/**
 * Advances a strictly monotonic composition request revision whenever the
 * film id, serialized snapshot, appearance options, or retry attempt changes.
 */
export function advanceCompositionRequestRevision(
  options: Readonly<{
    current: Readonly<RequestRevisionState>;
    triggerKey: string;
  }>,
): RequestRevisionState {
  const { current, triggerKey } = options;
  if (current.triggerKey === triggerKey) {
    return { ...current };
  }
  return { triggerKey, revision: current.revision + 1 };
}

/**
 * Combines `FontFitStatus` and `ThemeExportState` into the viewer's export,
 * diagnostic, and stale-preview state, labeling capability-invalid drafts
 * stale whenever a prior valid preview frame exists.
 */
export function buildCompositionThemeState(
  options: Readonly<BuildCompositionThemeStateOptions>,
): CompositionThemeState {
  const { replies, requestKey, isScene, hasDraftIssues } = options;
  const fitStatus = FontFitStatus.getDraftFitStatus(replies.previewState);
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
  const hasValidFrame =
    fitStatus.isPreviewStale || fitStatus.acknowledgedRevision !== undefined;
  const isPreviewStale =
    !isScene &&
    hasValidFrame &&
    (hasDraftIssues || exportState.kind !== "ready");
  const acknowledged =
    exportState.kind === "ready" ? fitStatus.acknowledgedRevision : undefined;
  return {
    exportState,
    usedTokens: replies.paths,
    fitIssues: replies.previewState.currentFitIssues,
    isPreviewStale,
    ...(acknowledged
      ? {
          acknowledgedIdentity: {
            hash: acknowledged.themeHash,
            filmFontSignature: acknowledged.filmFontSignature,
            requestKey: acknowledged.requestKey,
          },
        }
      : {}),
    retry: options.retry,
  };
}
