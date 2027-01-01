import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { DesktopSignedOutAction } from "./DesktopSignedOutAction/DesktopSignedOutAction";
import type { DesktopAccountState } from "./desktopSession.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  account: DesktopAccountState;
  onStartLogin?: () => Promise<void>;
  onCancelLogin?: (loginId: string) => Promise<void>;
}>;

/**
 * Says that the session has ended and offers to sign in again. Once the person
 * has started to, only that sign-in is shown.
 *
 * Rendered by `DesktopAccountSection`.
 */
export function DesktopSessionEndedNotice({
  account,
  onStartLogin,
  onCancelLogin,
}: Props): ReactNode {
  return (
    <Stack gap="sm">
      {account.session?.login ? null : (
        <Stack gap={2} role="status">
          <Text fw={600}>
            <Trans>Your session has ended</Trans>
          </Text>
          <Text size="sm" c="dimmed">
            <Trans>Sign in again to open your workspaces.</Trans>
          </Text>
        </Stack>
      )}
      <DesktopSignedOutAction
        account={account}
        onStartLogin={onStartLogin}
        onCancelLogin={onCancelLogin}
      />
    </Stack>
  );
}
