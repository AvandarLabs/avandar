import type { FontLoadSequence } from "./fontReadiness.types";

/**
 * Tracks monotonically increasing font-load request tokens so a late
 * settlement for a superseded selection cannot unblock or overwrite a newer
 * selection. Used by `useDocumentFontReadiness` and browser readiness tests.
 */
export function createFontLoadSequence(): FontLoadSequence {
  let latestToken = 0;
  let isCancelled = false;
  return {
    begin: () => {
      isCancelled = false;
      latestToken += 1;
      return latestToken;
    },
    isCurrent: (token) => {
      return !isCancelled && token === latestToken;
    },
    cancel: () => {
      isCancelled = true;
      latestToken += 1;
    },
  };
}
