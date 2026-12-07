/**
 * A stop in the refresh, with the fix to print under it. It is thrown so any
 * step can end the refresh early, and the refresh command catches it once.
 */
export type RefreshFailureError = Error & Readonly<{ fix: string }>;

/** What a stop tells the user: the problem, then how to fix it. */
export type RefreshFailureMessage = Readonly<{ problem: string; fix: string }>;

function _fromMessage(message: RefreshFailureMessage): RefreshFailureError {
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
 * Builds and recognizes the stops that end a refresh. Use it wherever a step
 * must stop with a printed problem and fix, for example a failed download or a
 * file that cannot be written. The refresh command prints a caught stop as a
 * failure line and a hint, and prints any other error with a generic hint.
 */
export const RefreshFailure = {
  /** The stop error for a problem and the fix that goes with it. */
  fromMessage: _fromMessage,

  /** Whether a caught value is a stop, so its problem and fix can print. */
  isFailure: _isFailure,

  /** The text of a caught value, for use as a problem line. */
  getMessageFromError: _getMessageFromError,
};
