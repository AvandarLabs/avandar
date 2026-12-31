import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { DesktopSignedOutAction } from "./DesktopSignedOutAction/DesktopSignedOutAction";
import type { ReactNode } from "react";

/**
 * Says that the session has ended and offers to sign in again.
 *
 * Rendered by `DesktopAccountSection`.
 */
export function DesktopSessionEndedNotice(): ReactNode {
  return (
    <Stack gap="sm">
      <Stack gap={2} role="status">
        <Text fw={600}>
          <Trans>Your session has ended</Trans>
        </Text>
        <Text size="sm" c="dimmed">
          <Trans>Sign in again to open your workspaces.</Trans>
        </Text>
      </Stack>
      <DesktopSignedOutAction />
    </Stack>
  );
}
