import { Trans } from "@lingui/react/macro";
import { DesktopAlertCard } from "./DesktopAlertCard";
import type { ReactNode } from "react";

/**
 * Says that a sign-out got no answer, and how to try again.
 *
 * Rendered by `DesktopSignedInPerson`.
 */
export function DesktopUnconfirmedSignOutAlert(): ReactNode {
  return (
    <DesktopAlertCard
      title={<Trans>Could not confirm that you are signed out</Trans>}
      description={
        <Trans>
          Avandar did not get an answer from its desktop services. Select Sign
          out to try again, or restart Avandar if this keeps happening.
        </Trans>
      }
    />
  );
}
