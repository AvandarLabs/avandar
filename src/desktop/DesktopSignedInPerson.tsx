import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { DesktopUnconfirmedSignOutAlert } from "./DesktopUnconfirmedSignOutAlert";
import type { SessionSnapshot } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { ReactNode } from "react";

type Props = Readonly<{
  session: SessionSnapshot;
  isOffline: boolean;
  isSigningOut: boolean;
  hasSignOutError: boolean;
  onSignOut?: () => Promise<void>;
}>;

/**
 * Names the signed-in person and offers to sign out.
 *
 * Rendered by `DesktopAccountSection`.
 */
export function DesktopSignedInPerson({
  session,
  isOffline,
  isSigningOut,
  hasSignOutError,
  onSignOut,
}: Props): ReactNode {
  const personName = session.identity?.name;
  const onSignOutClick = () => {
    void onSignOut?.();
  };

  return (
    <Stack gap="sm" align="flex-start">
      <Stack gap={2} role="status">
        <Text fw={600}>
          {personName ? (
            <Trans>Signed in as {personName}</Trans>
          ) : (
            <Trans>You are signed in</Trans>
          )}
        </Text>
        {isOffline ? (
          <Text size="sm" c="dimmed">
            <Trans>
              Avandar cannot reach its server right now. It will reconnect on
              its own.
            </Trans>
          </Text>
        ) : null}
      </Stack>
      {hasSignOutError ? <DesktopUnconfirmedSignOutAlert /> : null}
      <Button
        type="button"
        variant="default"
        radius="sm"
        loading={isSigningOut}
        onClick={onSignOutClick}
      >
        <Trans>Sign out</Trans>
      </Button>
    </Stack>
  );
}
