import { Trans } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";

/** Shown in the publish modal when the dashboard references no datasets. */
export function PublishSliceEmptyState(): ReactNode {
  return (
    <Stack gap={4}>
      <Title order={5} fw={600}>
        <Trans>Data scope</Trans>
      </Title>
      <Text size="xs" c="dimmed">
        <Trans>
          This dashboard doesn't reference any datasets: nothing to publish.
        </Trans>
      </Text>
    </Stack>
  );
}
