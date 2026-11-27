import type { FilmTextFitIssue } from "../showcase/textFit/filmTextFit.types";

/** Identity tuple tying a draft preview and export to one exact revision. */
export type DraftRevisionIdentity = {
  requestKey: string;
  themeHash: string;
  filmFontSignature: string;
};

/** Incoming preview validation, font-readiness, or player reply payload. */
export type DraftPreviewReply = {
  requestKey?: string;
  themeHash?: string;
  filmFontSignature?: string;
  fitOk?: boolean;
  fontsReady?: boolean;
  fitIssues?: readonly FilmTextFitIssue[];
  errorCode?: string;
  errorMessage?: string;
};

/** State tracked across draft edits and asynchronous player replies. */
export type DraftPreviewState = {
  currentRevision: DraftRevisionIdentity;
  lastValidRevision?: DraftRevisionIdentity;
  currentReply?: DraftPreviewReply;
  currentFitIssues: readonly FilmTextFitIssue[];
  fontError?: string;
};

/** Formatted fit diagnostic naming item, field, slot, face, and bounds. */
export type FormattedFitDiagnostic = {
  item: string;
  field: string;
  slotId: string;
  tokenPath: string;
  face: string;
  detail: string;
  message: string;
};

/** Export gate and preview status derived for the active draft revision. */
export type DraftFitStatus = {
  canDownload: boolean;
  isPreviewStale: boolean;
  status: "ready" | "pending" | "fit-failed" | "font-failed";
  diagnostics: readonly FormattedFitDiagnostic[];
  fontError?: string;
  acknowledgedRevision?: DraftRevisionIdentity;
};

/** Save eligibility separating capability errors from content-fit warnings. */
export type ThemeSavePolicy = {
  canSave: boolean;
  blockReason?: "capability-invalid";
  hasFitWarning: boolean;
  warningMessage?: string;
};
