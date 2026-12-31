import { Trans } from "@lingui/react/macro";
import { DesktopAlertCard } from "./DesktopAlertCard";
import type { ReactNode } from "react";

type Props = Readonly<{
  /** No Retry button is offered, so a restart is the way on. */
  isRetryRefused: boolean;
}>;

/**
 * Says that the saved sign-in could not be removed, and what to do next.
 *
 * Rendered by `DesktopAccountSection`.
 */
export function DesktopUnfinishedSignOutAlert({
  isRetryRefused,
}: Props): ReactNode {
  return (
    <DesktopAlertCard
      title={<Trans>Could not finish signing you out</Trans>}
      description={
        // While a retry runs there is no error, and the text stays.
        isRetryRefused ? (
          <Trans>
            Avandar could not remove your saved sign-in from your computer's
            password storage. Follow the steps below to allow access and restart
            Avandar. If you are still signed in, sign out again.
          </Trans>
        ) : (
          <Trans>
            Avandar could not remove your saved sign-in from your computer's
            password storage. Unlock that storage or allow access to it, then
            select Retry below to finish signing out.
          </Trans>
        )
      }
    />
  );
}
