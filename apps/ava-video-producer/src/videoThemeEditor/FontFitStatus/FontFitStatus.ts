import { VIDEO_FONT_REGISTRY } from "../../videoTheme/videoFontRegistry/VideoFonts";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type {
  DraftFitStatus,
  DraftPreviewReply,
  DraftPreviewState,
  DraftRevisionIdentity,
  FormattedFitDiagnostic,
  ThemeSavePolicy,
} from "./FontFitStatus.types";

type CompleteReadyReply = DraftPreviewReply & {
  requestKey: string;
  themeHash: string;
  filmFontSignature: string;
  fitOk: true;
  fontsReady: true;
};

function _formatFaceLabel(
  options: Readonly<{ fontId: string; instanceId: string }>,
): string {
  const entry = Object.hasOwn(VIDEO_FONT_REGISTRY, options.fontId)
    ? VIDEO_FONT_REGISTRY[options.fontId as keyof typeof VIDEO_FONT_REGISTRY]
    : undefined;
  const label = entry ? entry.label : options.fontId;
  return options.instanceId ? `${label} (${options.instanceId})` : label;
}

function _formatDiagnosticDetail(issue: Readonly<FilmTextFitIssue>): string {
  if (issue.codePoint !== undefined) {
    const hex = issue.codePoint.toString(16).toUpperCase().padStart(4, "0");
    return `Unsupported code point U+${hex}`;
  }
  if (issue.required !== undefined && issue.available !== undefined) {
    const required = Number(issue.required.toFixed(1));
    const available = Number(issue.available.toFixed(1));
    return `Required ${required} px vs available ${available} px`;
  }
  return issue.offendingText
    ? `Offending text: "${issue.offendingText}"`
    : issue.reason;
}

function _isCompleteReadyReply(
  reply: Readonly<DraftPreviewReply>,
): reply is Readonly<CompleteReadyReply> {
  return (
    typeof reply.requestKey === "string" &&
    reply.requestKey.length > 0 &&
    typeof reply.themeHash === "string" &&
    reply.themeHash.length > 0 &&
    typeof reply.filmFontSignature === "string" &&
    reply.filmFontSignature.length > 0 &&
    reply.fitOk === true &&
    reply.fontsReady === true &&
    reply.errorCode === undefined &&
    (reply.fitIssues === undefined || reply.fitIssues.length === 0)
  );
}

function _matchesRevision(
  options: Readonly<{
    revision: Readonly<DraftRevisionIdentity>;
    reply: Readonly<DraftPreviewReply>;
  }>,
): boolean {
  const { revision, reply } = options;
  if (
    !_isCompleteReadyReply(reply) ||
    reply.requestKey !== revision.requestKey ||
    reply.themeHash !== revision.themeHash
  ) {
    return false;
  }
  return (
    revision.filmFontSignature === undefined ||
    reply.filmFontSignature === revision.filmFontSignature
  );
}

function _formatFitDiagnostic(
  issue: Readonly<FilmTextFitIssue>,
): FormattedFitDiagnostic {
  const face = _formatFaceLabel({
    fontId: issue.fontId,
    instanceId: issue.instanceId,
  });
  return {
    item: issue.item,
    field: issue.field,
    slotId: issue.slotId,
    tokenPath: issue.tokenPath,
    face,
    detail: _formatDiagnosticDetail(issue),
    message: issue.message,
  };
}

function _createDraftPreviewState(
  revision: Readonly<DraftRevisionIdentity>,
): DraftPreviewState {
  return { currentRevision: { ...revision }, currentFitIssues: [] };
}

function _advanceDraftRevision(
  options: Readonly<{
    state: Readonly<DraftPreviewState>;
    revision: Readonly<DraftRevisionIdentity>;
    fitIssues?: readonly FilmTextFitIssue[];
  }>,
): DraftPreviewState {
  const { state, revision, fitIssues = [] } = options;
  return {
    currentRevision: { ...revision },
    lastValidRevision: state.lastValidRevision,
    currentFitIssues: [...fitIssues],
  };
}

function _receiveStaleReply(
  options: Readonly<{
    state: Readonly<DraftPreviewState>;
    reply: Readonly<DraftPreviewReply>;
  }>,
): DraftPreviewState {
  const { state, reply } = options;
  if (!state.lastValidRevision && _isCompleteReadyReply(reply)) {
    const lastValidRevision: DraftRevisionIdentity = {
      requestKey: reply.requestKey,
      themeHash: reply.themeHash,
      filmFontSignature: reply.filmFontSignature,
    };
    return { ...state, lastValidRevision };
  }
  return { ...state };
}

function _isFitFailureReply(reply: Readonly<DraftPreviewReply>): boolean {
  return (
    reply.errorCode === "text-fit-failed" ||
    reply.fitOk === false ||
    (reply.fitIssues !== undefined && reply.fitIssues.length > 0)
  );
}

function _receiveDraftReply(
  options: Readonly<{
    state: Readonly<DraftPreviewState>;
    reply: Readonly<DraftPreviewReply>;
  }>,
): DraftPreviewState {
  const { state, reply } = options;
  if (reply.requestKey !== state.currentRevision.requestKey) {
    return _receiveStaleReply({ state, reply });
  }
  if (reply.errorCode === "font-load-failed") {
    return {
      ...state,
      currentReply: { ...reply },
      fontError: reply.errorMessage ?? "Required local fonts failed to load.",
    };
  }
  if (_isFitFailureReply(reply)) {
    const issues = reply.fitIssues
      ? [...reply.fitIssues]
      : state.currentFitIssues;
    return {
      ...state,
      currentReply: { ...reply },
      currentFitIssues: issues,
      fontError: undefined,
    };
  }
  if (_matchesRevision({ revision: state.currentRevision, reply })) {
    const lastValidRevision: DraftRevisionIdentity = {
      ...state.currentRevision,
      filmFontSignature: reply.filmFontSignature,
    };
    return {
      currentRevision: state.currentRevision,
      lastValidRevision,
      currentReply: { ...reply },
      currentFitIssues: [],
    };
  }
  return { ...state, currentReply: { ...reply }, fontError: undefined };
}

function _hasFitFailure(state: Readonly<DraftPreviewState>): boolean {
  return (
    state.currentFitIssues.length > 0 ||
    state.currentReply?.fitOk === false ||
    state.currentReply?.errorCode === "text-fit-failed"
  );
}

function _getDraftFitStatus(
  state: Readonly<DraftPreviewState>,
): DraftFitStatus {
  const isPreviewStale = state.lastValidRevision !== undefined;
  if (_hasFitFailure(state)) {
    return {
      canDownload: false,
      isPreviewStale,
      status: "fit-failed",
      diagnostics: state.currentFitIssues.map(_formatFitDiagnostic),
    };
  }
  if (state.fontError !== undefined) {
    return {
      canDownload: false,
      isPreviewStale,
      status: "font-failed",
      diagnostics: [],
      fontError: state.fontError,
    };
  }
  const reply = state.currentReply;
  if (reply && _matchesRevision({ revision: state.currentRevision, reply })) {
    return {
      canDownload: true,
      isPreviewStale: false,
      status: "ready",
      diagnostics: [],
      acknowledgedRevision: {
        ...state.currentRevision,
        filmFontSignature: reply.filmFontSignature,
      },
    };
  }
  return {
    canDownload: false,
    isPreviewStale,
    status: "pending",
    diagnostics: [],
  };
}

function _getThemeSavePolicy(
  options: Readonly<{
    hasCapabilityIssues: boolean;
    currentItemFitIssues: readonly FilmTextFitIssue[];
    catalogFailedCount: number;
  }>,
): ThemeSavePolicy {
  if (options.hasCapabilityIssues) {
    return {
      canSave: false,
      blockReason: "capability-invalid",
      hasFitWarning: false,
    };
  }
  const totalFailures = Math.max(
    options.catalogFailedCount,
    options.currentItemFitIssues.length > 0 ? 1 : 0,
  );
  if (totalFailures > 0) {
    const noun = totalFailures === 1 ? "fixture has" : "fixtures have";
    return {
      canSave: true,
      hasFitWarning: true,
      warningMessage: `Text fit warning: ${totalFailures} ${noun} overflow or coverage errors. You can still save this theme, but affected previews and exports remain blocked.`,
    };
  }
  return { canSave: true, hasFitWarning: false };
}

/**
 * Coordinates current-draft font-fit diagnostics, stale-preview detection,
 * export acknowledgement matching, and save eligibility policy.
 */
export const FontFitStatus = {
  /** Formats one text-fit issue with item, field, slot, face, and bounds. */
  formatFitDiagnostic: _formatFitDiagnostic,
  /** Seeds preview tracking state for an initial draft revision. */
  createDraftPreviewState: _createDraftPreviewState,
  /** Advances tracking to a new monotonic draft revision, keeping valid. */
  advanceDraftRevision: _advanceDraftRevision,
  /** Applies an asynchronous player reply without letting stale replies win. */
  receiveDraftReply: _receiveDraftReply,
  /** Derives export readiness, stale-preview flag, and active diagnostics. */
  getDraftFitStatus: _getDraftFitStatus,
  /** Separates capability-invalid save refusal from fit-only save warning. */
  getThemeSavePolicy: _getThemeSavePolicy,
};
