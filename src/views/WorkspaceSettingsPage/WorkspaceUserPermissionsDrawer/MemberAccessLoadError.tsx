import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { useEffect } from "react";
import { WorkspaceMembershipNotFoundError } from "@/clients/permissions/WorkspaceMembershipNotFoundError";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { Logger } from "@/utils/Logger";

type Props = {
  error: Error;
  displayName: string;
  onRetry: () => void;
};

/**
 * Stands in for the member permissions form when the member's current access
 * cannot be read, and logs why.
 */
export function MemberAccessLoadError({
  error,
  displayName,
  onRetry,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();
  const isOnline = useIsOnline();
  useEffect(() => {
    Logger.error(error, { devMsg: "Loading member permissions failed" });
  }, [error]);

  return error instanceof WorkspaceMembershipNotFoundError ? (
    <Callout
      titleOrder={5}
      messageSize="sm"
      title={t`${displayName} is no longer a member of this workspace`}
      message={t`To give them access, invite them again.`}
    />
  ) : (
    <Callout
      titleOrder={5}
      messageSize="sm"
      title={t`We could not load access for ${displayName}`}
      message={
        isOnline
          ? t`Try again in a moment, or reach out to support if it keeps happening.`
          : t`You're offline. Reconnect, then try again.`
      }
    >
      <Button
        variant="default"
        size="compact-sm"
        w="fit-content"
        onClick={onRetry}
      >
        <Trans>Try again</Trans>
      </Button>
    </Callout>
  );
}
