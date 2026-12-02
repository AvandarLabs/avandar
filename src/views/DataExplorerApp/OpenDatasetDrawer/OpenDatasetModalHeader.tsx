import { Trans } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";

/** Header title and subtitle for the Open Dataset modal. */
export function OpenDatasetModalHeader(): ReactNode {
  return (
    <Stack gap={2}>
      <Title order={4}>
        <Trans>Open dataset</Trans>
      </Title>
      <Text c="dimmed" size="sm">
        <Trans>
          Choose a saved dataset or import new data into your workspace.
        </Trans>
      </Text>
    </Stack>
  );
}
