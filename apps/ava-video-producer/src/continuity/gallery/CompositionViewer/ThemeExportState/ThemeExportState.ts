import {
  FILM_REFUSAL_CODES,
  FilmThemeMessages,
} from "../../../../showcase/FilmThemeMessages/FilmThemeMessages";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { VideoThemeIssue } from "../../../../videoTheme/videoTheme.types";

/** Why an export cannot use the draft's theme. */
export type ThemeRefusalReason =
  | (typeof FILM_REFUSAL_CODES)[number]
  | "theme-issues"
  | "draft-issues";

/** Whether a download may render the theme the live player shows. */
export type ThemeExportState =
  | { kind: "ready" }
  | { kind: "pending" }
  | { kind: "timed-out" }
  | { kind: "refused"; reason: ThemeRefusalReason };

/**
 * The live player's latest answer: a resolved hash and readiness flags, or the
 * issues it refused with.
 */
export type ThemeAcknowledgement = {
  hash?: string;
  issues: readonly VideoThemeIssue[];
  filmFontSignature?: string;
  fitOk?: boolean;
  fontsReady?: boolean;
  fitIssues?: readonly FilmTextFitIssue[];
};

/** An acknowledgement with the theme request the player echoed in it. */
export type ReceivedThemeAcknowledgement = ThemeAcknowledgement & {
  requestKey: string | undefined;
};

type ThemeExportStateInput = {
  isScene: boolean;
  hasDraftIssues: boolean;
  expectedHash: string | undefined;
  expectedRequestKey?: string;
  expectedFilmFontSignature?: string;
  requireStrictReadiness?: boolean;
  acknowledgement:
    | Readonly<ReceivedThemeAcknowledgement | ThemeAcknowledgement>
    | undefined;
  isTimedOut: boolean;
};

function _isPlayerErrorCode(
  message: string,
): message is (typeof FILM_REFUSAL_CODES)[number] {
  return (FILM_REFUSAL_CODES as readonly string[]).includes(message);
}

function _reasonFromIssues(
  issues: readonly VideoThemeIssue[],
): ThemeRefusalReason {
  const [first] = issues;
  return issues.length === 1 &&
    first.path === "" &&
    _isPlayerErrorCode(first.message)
    ? first.message
    : "theme-issues";
}

function _matchesExpectedReadiness(
  input: Readonly<ThemeExportStateInput>,
): boolean {
  const { acknowledgement, expectedHash, expectedRequestKey } = input;
  if (!acknowledgement || acknowledgement.hash !== expectedHash) {
    return false;
  }
  const ackRequestKey =
    "requestKey" in acknowledgement ? acknowledgement.requestKey : undefined;
  if (
    expectedRequestKey !== undefined &&
    ackRequestKey !== expectedRequestKey
  ) {
    return false;
  }
  if (
    input.expectedFilmFontSignature !== undefined &&
    acknowledgement.filmFontSignature !== input.expectedFilmFontSignature
  ) {
    return false;
  }
  if (acknowledgement.fontsReady === false) {
    return false;
  }
  if (input.requireStrictReadiness) {
    return (
      acknowledgement.fitOk === true &&
      acknowledgement.fontsReady === true &&
      typeof acknowledgement.filmFontSignature === "string" &&
      acknowledgement.filmFontSignature.length > 0
    );
  }
  return true;
}

/**
 * Where a composition's export stands against its live player. Scene studies
 * take no theme, so they are always ready. Otherwise draft issues and player
 * refusals block the export with a reason, matching hash/revision/signature/
 * fit/font readiness makes it ready, and silence times out.
 */
function _getThemeExportState(
  input: Readonly<ThemeExportStateInput>,
): ThemeExportState {
  const { isScene, hasDraftIssues, expectedHash, acknowledgement } = input;
  if (isScene) {
    return { kind: "ready" };
  }
  if (hasDraftIssues) {
    return { kind: "refused", reason: "draft-issues" };
  }
  if (expectedHash === undefined) {
    return { kind: "refused", reason: "theme-unresolvable" };
  }
  if (acknowledgement && acknowledgement.hash === undefined) {
    return {
      kind: "refused",
      reason: _reasonFromIssues(acknowledgement.issues),
    };
  }
  if (acknowledgement?.fitOk === false) {
    return { kind: "refused", reason: "text-fit-failed" };
  }
  return _matchesExpectedReadiness(input)
    ? { kind: "ready" }
    : input.isTimedOut
      ? { kind: "timed-out" }
      : { kind: "pending" };
}

/**
 * The acknowledgement that still answers the current theme request. A resolved
 * hash stays so `getThemeExportState` can compare its hash and revision. A
 * refusal only counts for the exact request it answers.
 */
function _getCurrentAcknowledgement({
  acknowledgement,
  requestKey,
}: Readonly<{
  acknowledgement: Readonly<ReceivedThemeAcknowledgement> | undefined;
  requestKey: string | undefined;
}>): ReceivedThemeAcknowledgement | undefined {
  if (!acknowledgement || acknowledgement.hash !== undefined) {
    return acknowledgement;
  }
  return acknowledgement.requestKey === requestKey
    ? acknowledgement
    : undefined;
}

/**
 * Reads a posted message as the theme answer for film `id`, tagged with the
 * request the player echoed plus optional font signature and fit diagnostics.
 */
function _receiveThemeAcknowledgement({
  data,
  id,
}: Readonly<{
  data: unknown;
  id: string;
}>): ReceivedThemeAcknowledgement | undefined {
  const message = { data, id };
  if (!FilmThemeMessages.isFilmThemeAcknowledgement(message)) {
    return undefined;
  }
  const { data: acknowledgement } = message;
  const { requestKey, filmFontSignature } = acknowledgement;
  const shared = filmFontSignature === undefined ? {} : { filmFontSignature };
  if (acknowledgement.type === "film-theme") {
    return {
      hash: acknowledgement.hash,
      issues: [],
      requestKey,
      ...shared,
      ...(acknowledgement.fitOk === undefined
        ? {}
        : { fitOk: acknowledgement.fitOk }),
      ...(acknowledgement.fontsReady === undefined
        ? {}
        : { fontsReady: acknowledgement.fontsReady }),
    };
  }
  const fitIssues = acknowledgement.fitIssues as
    | readonly FilmTextFitIssue[]
    | undefined;
  return {
    issues: acknowledgement.issues,
    requestKey,
    ...shared,
    ...(fitIssues === undefined ? {} : { fitIssues }),
  };
}

/**
 * Tracks acknowledged player themes before CompositionViewer exports a film.
 */
export const ThemeExportState = {
  /** Where a composition's export stands against its live player. */
  getThemeExportState: _getThemeExportState,
  /** The acknowledgement that still answers the current theme request. */
  getCurrentAcknowledgement: _getCurrentAcknowledgement,
  /**
   * Reads a posted message as the theme answer for film `id`, tagged with the
   * request the player says it answers.
   */
  receiveThemeAcknowledgement: _receiveThemeAcknowledgement,
};
