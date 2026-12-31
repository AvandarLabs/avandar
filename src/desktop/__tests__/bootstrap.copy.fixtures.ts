/**
 * Expected user-facing copy and hidden diagnostic codes for the desktop
 * bootstrap tests.
 */

import type { Part } from "$/platform/ipc/contracts/HostContracts";

const EXPECTED_PART_COPY: Record<Part, string> = {
  session: "Could not start your account session",
  database: "Could not open local storage",
  query: "Could not start local queries",
};

const EXPECTED_MANUAL_PART_COPY: Record<Part, string> = {
  session: "Check your computer's keychain or credential permissions",
  database: "Check that Avandar has permission to use its app data folder",
  query: "Close other apps using heavy memory and restart Avandar",
};

const FORBIDDEN_VISIBLE_CODES: readonly string[] = [
  "Diagnostic code",
  "desktop_session_failed",
  "desktop_database_failed",
  "desktop_query_failed",
  "host_unavailable",
  "invalid_snapshot",
  "retry_failed",
  "internal_error",
  "part_not_retryable",
  "unauthorized_origin",
  "unauthorized_webview",
  "subframe_denied",
  "close_reply_unknown",
  "profile_in_use",
  "storage_unavailable",
  "insufficient_space",
  "profile_lease_lost",
  "credential_store_locked",
  "credential_access_denied",
  "session_not_configured",
];

/** Returns the expected user-facing English title for a failed part. */
export function getExpectedFailureCopyForPart(part: Part): string {
  return EXPECTED_PART_COPY[part];
}

/** Returns the expected manual recovery instruction fragment for a part. */
export function getExpectedManualCopyForPart(part: Part): string {
  return EXPECTED_MANUAL_PART_COPY[part];
}

/** Asserts that no allowlisted technical diagnostic code renders in `el`. */
export function expectNoVisibleErrorCodes(element: HTMLElement): void {
  const text = element.textContent ?? "";
  FORBIDDEN_VISIBLE_CODES.forEach((code) => {
    if (text.includes(code)) {
      throw new Error(`Unexpected visible diagnostic code "${code}" in alert`);
    }
  });
}
