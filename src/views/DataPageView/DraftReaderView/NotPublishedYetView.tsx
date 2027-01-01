import { Paper } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";

/** Explains what a viewer can expect at the address of an unpublished page. */
export function NotPublishedYetView(): ReactNode {
  return (
    <Paper p="xxl" maw={720} mx="auto">
      <Stack gap="xs">
        <Title order={2} fw={650}>
          <Trans>This page is not published yet</Trans>
        </Title>
        <Text c="neutral.7">
          <Trans>It opens here once it is published.</Trans>
        </Text>
      </Stack>
    </Paper>
  );
}
