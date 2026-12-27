import { Trans } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import type { ReactNode } from "react";

/** Alert shown when columns for map-only datasets fail to load. */
export function MapColumnsError({
  onRetry,
}: Readonly<{ onRetry: () => void }>): ReactNode {
  return (
    <Group>
      <Text size="sm" c="danger" role="alert">
        <Trans>We couldn't load the columns for datasets used by maps.</Trans>
      </Text>
      <Button variant="light" size="xs" onClick={onRetry}>
        <Trans>Try again</Trans>
      </Button>
    </Group>
  );
}
