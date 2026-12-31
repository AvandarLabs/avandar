import { matchLiteral } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import type {
  HostErrorCode,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { MessageDescriptor } from "@lingui/core";

/**
 * Cause and next step of one failure. Without `retryable` another attempt
 * cannot help, so the alert offers none.
 */
export type DesktopPartErrorCopy = {
  retryable?: MessageDescriptor;
  manual: MessageDescriptor;
};

const PROFILE_IN_USE: DesktopPartErrorCopy = {
  retryable: msg`Another open copy of Avandar is using your data on this computer. Close that copy, then select Retry.`,
  manual: msg`Another open copy of Avandar is using your data on this computer. Close that copy, then restart Avandar.`,
};

const STORAGE_UNAVAILABLE: DesktopPartErrorCopy = {
  retryable: msg`Avandar could not use its storage on this computer. Check that you have permission to open the Avandar app data folder, then select Retry. If this keeps happening, restart your computer.`,
  manual: msg`Avandar could not use its storage on this computer. Check that you have permission to open the Avandar app data folder, then restart Avandar. If this keeps happening, contact support.`,
};

/** The session part keeps the sign-in outside the app data folder. */
const SESSION_STORAGE_UNAVAILABLE: DesktopPartErrorCopy = {
  retryable: msg`Avandar could not use your computer's password storage or its own app data folder. Check that both are available and that you have permission to use them, then select Retry. On a Mac, the password storage is the login keychain in Keychain Access. If this keeps happening, restart your computer.`,
  manual: msg`Avandar could not use your computer's password storage or its own app data folder. Check that both are available and that you have permission to use them, then restart Avandar. On a Mac, the password storage is the login keychain in Keychain Access. If this keeps happening, contact support.`,
};

const INSUFFICIENT_SPACE: DesktopPartErrorCopy = {
  retryable: msg`This computer does not have enough free disk space to open your Avandar data. Free up some space, then select Retry.`,
  manual: msg`This computer does not have enough free disk space to open your Avandar data. Free up some space, then restart Avandar.`,
};

const PROFILE_LEASE_LOST: DesktopPartErrorCopy = {
  manual: msg`Avandar lost its protected access to your data on this computer and stopped using it. It did not delete or reset anything. Quit every open copy of Avandar, then open it again.`,
};

const CREDENTIAL_STORE_LOCKED: DesktopPartErrorCopy = {
  retryable: msg`Your computer's password storage is locked, so Avandar cannot use your saved sign-in. Unlock it, then select Retry. On a Mac, open Keychain Access and unlock the login keychain.`,
  manual: msg`Your computer's password storage is locked, so Avandar cannot use your saved sign-in. Unlock it, then restart Avandar. On a Mac, open Keychain Access and unlock the login keychain.`,
};

const CREDENTIAL_ACCESS_DENIED: DesktopPartErrorCopy = {
  retryable: msg`Avandar was not allowed to use your saved sign-in in your computer's password storage. Select Retry, then allow access when your computer asks.`,
  manual: msg`Avandar is not allowed to use your computer's password storage, so it cannot use your saved sign-in. On a Mac, open Keychain Access and allow Avandar to use its saved item. On Windows, ask the person who manages this computer for access. Then restart Avandar.`,
};

const SESSION_NOT_CONFIGURED: DesktopPartErrorCopy = {
  manual: msg`This copy of Avandar is missing its sign-in settings, so you cannot sign in with it. Download Avandar again and install the new copy. If this keeps happening, contact support.`,
};

/**
 * Gets the cause and next step to show for a failed desktop part, chosen by its
 * error code, and by the part where one code has several causes. Undefined for
 * a code that names no cause a person can act on.
 *
 * Used by `DesktopPartAlert`, which then explains the failed part in general.
 */
export function getDesktopPartErrorCopyFromCode(
  options: Readonly<{ code: HostErrorCode; part: Part }>,
): DesktopPartErrorCopy | undefined {
  return matchLiteral(options.code, {
    profile_in_use: PROFILE_IN_USE,
    storage_unavailable:
      options.part === "session"
        ? SESSION_STORAGE_UNAVAILABLE
        : STORAGE_UNAVAILABLE,
    insufficient_space: INSUFFICIENT_SPACE,
    profile_lease_lost: PROFILE_LEASE_LOST,
    credential_store_locked: CREDENTIAL_STORE_LOCKED,
    credential_access_denied: CREDENTIAL_ACCESS_DENIED,
    session_not_configured: SESSION_NOT_CONFIGURED,
    unauthorized_origin: undefined,
    unauthorized_webview: undefined,
    subframe_denied: undefined,
    unknown_operation: undefined,
    invalid_payload: undefined,
    payload_too_large: undefined,
    part_not_retryable: undefined,
    close_reply_unknown: undefined,
    internal_error: undefined,
  });
}
