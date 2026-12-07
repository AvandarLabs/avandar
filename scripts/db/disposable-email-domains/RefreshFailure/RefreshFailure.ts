/**
 * A stop in the refresh, with the fix to print under it. It is thrown so any
 * step can end the refresh early, and the refresh command catches it once.
 */
export type RefreshFailureError = Error & { fix: string };

/** What a stop tells the user: the problem, then how to fix it. */
export type RefreshFailureMessage = { problem: string; fix: string };

/** The most characters of an untrusted line that a message echoes. */
const ECHO_MAXIMUM_CHARACTERS = 200;

function _fromMessage(
  message: Readonly<RefreshFailureMessage>,
): RefreshFailureError {
  return Object.assign(new Error(message.problem), { fix: message.fix });
}

function _isFailure(error: unknown): error is RefreshFailureError {
  return (
    error instanceof Error && "fix" in error && typeof error.fix === "string"
  );
}

function _getMessageFromError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Makes an untrusted line safe to print. Control characters are removed, so a
 * line cannot write terminal codes. A line longer than 200 characters is cut to
 * 197 characters and ends with an ellipsis, so it cannot flood a message.
 */
function _makeEchoTextFromLine(line: string): string {
  const printableCharacters = [...line].filter((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint >= 0x20 && (codePoint < 0x7f || codePoint > 0x9f);
  });
  if (printableCharacters.length <= ECHO_MAXIMUM_CHARACTERS) {
    return printableCharacters.join("");
  }
  const keptCharacters = printableCharacters.slice(
    0,
    ECHO_MAXIMUM_CHARACTERS - 3,
  );
  return `${keptCharacters.join("")}...`;
}

/**
 * Builds and recognizes the stops that end a refresh, and makes untrusted text
 * safe to print. Its callers are `_refreshDomainList` and `_runRefresh` in the
 * refresh command; `_requestGitHub`, `_fetchGitHubText`,
 * `_fetchLatestUpstreamCommitSha`, and `_parseDownloadedDomains` in the
 * upstream download; `_stageWrites` and `_renameStagedWrites` in the planned
 * writes; and `_describeBlock` in the refresh command and `_parseDomainList`
 * in the domain list module, which both call `makeEchoTextFromLine`.
 */
export const RefreshFailure = {
  /** The stop error for a problem and the fix that goes with it. */
  fromMessage: _fromMessage,

  /** Whether a caught value is a stop, so its problem and fix can print. */
  isFailure: _isFailure,

  /** The text of a caught value, for use as a problem line. */
  getMessageFromError: _getMessageFromError,

  /** An untrusted line made safe to print. No control characters, 200 max. */
  makeEchoTextFromLine: _makeEchoTextFromLine,
};
