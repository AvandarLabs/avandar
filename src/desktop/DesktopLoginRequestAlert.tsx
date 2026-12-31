import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { DesktopAlertCard } from "./DesktopAlertCard";
import type { DesktopLoginFailure } from "./desktopSession.types";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type Props = Readonly<{
  failure: DesktopLoginFailure;
  /** The browser sign-in is still open, so its controls are still there. */
  isLoginShown: boolean;
}>;

const ACCESS_DENIED_WITHOUT_PROMPT = msg`Avandar is not allowed to use your computer's password storage, and it needs that storage to sign you in. On a Mac, open Keychain Access and allow Avandar to use its saved item. On Windows, ask the person who manages this computer for access. Then restart Avandar.`;

const UNKNOWN_START_FAILURE = msg`No sign-in page opened. Start the sign-in again, or restart Avandar if this keeps happening.`;

const START_FAILURE_COPY: Partial<
  Record<DesktopLoginFailure["code"], MessageDescriptor>
> = {
  credential_store_locked: msg`Your computer's password storage is locked, and Avandar needs it to sign you in. Unlock it, then start the sign-in again. On a Mac, open Keychain Access and unlock the login keychain.`,
  credential_access_denied: msg`Avandar was not allowed to use your computer's password storage, and it needs that storage to sign you in. Start the sign-in again, then allow access when your computer asks.`,
  storage_unavailable: msg`Avandar could not use your computer's password storage, and it needs that storage to sign you in. Check that it is available and that you have permission to use it, then start the sign-in again. On a Mac, it is the login keychain in Keychain Access.`,
};

function _getStartFailureCopy({
  code,
  retryable,
}: DesktopLoginFailure): MessageDescriptor {
  if (code === "credential_access_denied" && !retryable) {
    return ACCESS_DENIED_WITHOUT_PROMPT;
  }
  return START_FAILURE_COPY[code] ?? UNKNOWN_START_FAILURE;
}

const UNKNOWN_CANCEL_FAILURE = msg`Avandar could not confirm that the sign-in is gone from this computer. If Avandar waits for the browser again after a restart, select Cancel there. If it opens signed in, select Sign out.`;

const CANCEL_STORAGE_FAILURE = msg`Avandar could not remove it from this computer. Check that your computer's password storage is unlocked and that Avandar may use it. If Avandar waits for the browser again after a restart, select Cancel there. If it opens signed in, select Sign out.`;

const CANCEL_FAILURE_COPY: Partial<
  Record<DesktopLoginFailure["code"], MessageDescriptor>
> = {
  credential_store_locked: CANCEL_STORAGE_FAILURE,
  credential_access_denied: CANCEL_STORAGE_FAILURE,
  storage_unavailable: CANCEL_STORAGE_FAILURE,
};

/**
 * Says that a browser sign-in could not be started or cancelled, and what to do
 * next. It names the controls beside it and has none of its own.
 *
 * Rendered by `DesktopSignedOutAction`.
 */
export function DesktopLoginRequestAlert({
  failure,
  isLoginShown,
}: Props): ReactNode {
  const { i18n } = useLingui();
  if (failure.kind === "start") {
    return (
      <DesktopAlertCard
        title={<Trans>Could not start the sign-in</Trans>}
        description={i18n._(_getStartFailureCopy(failure))}
      />
    );
  }
  return isLoginShown ? (
    <DesktopAlertCard
      title={<Trans>Could not cancel the sign-in</Trans>}
      description={
        <Trans>
          The sign-in is still open. Select Cancel again, or restart Avandar if
          this keeps happening.
        </Trans>
      }
    />
  ) : (
    <DesktopAlertCard
      title={<Trans>Could not finish cancelling the sign-in</Trans>}
      description={i18n._(
        CANCEL_FAILURE_COPY[failure.code] ?? UNKNOWN_CANCEL_FAILURE,
      )}
    />
  );
}
