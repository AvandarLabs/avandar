import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

/**
 * Says that the sign-in is still being checked.
 *
 * Rendered by `DesktopAccountSection`.
 */
export function DesktopSignInCheckNotice(): ReactNode {
  return (
    <Text size="sm" c="dimmed" role="status">
      <Trans>Checking your sign-in</Trans>
    </Text>
  );
}
