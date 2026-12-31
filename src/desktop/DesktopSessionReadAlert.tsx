import { Trans } from "@lingui/react/macro";
import { DesktopAlertCard } from "./DesktopAlertCard";
import type { ReactNode } from "react";

type Props = Readonly<{
  onRefreshAccount?: () => Promise<void>;
}>;

/**
 * Says that the sign-in could not be checked, and offers to check again.
 *
 * Rendered by `DesktopAccountSection`.
 */
export function DesktopSessionReadAlert({
  onRefreshAccount,
}: Props): ReactNode {
  const onRetry = () => {
    void onRefreshAccount?.();
  };
  return (
    <DesktopAlertCard
      title={<Trans>Could not check whether you are signed in</Trans>}
      description={
        <Trans>
          Avandar did not get an answer from its desktop services. Select Retry
          to check again, or restart Avandar if this keeps happening.
        </Trans>
      }
      onRetry={onRefreshAccount ? onRetry : undefined}
    />
  );
}
