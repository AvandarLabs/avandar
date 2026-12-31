import { Trans } from "@lingui/react/macro";
import { Group, Text, Title } from "@mantine/core";
import { IconShieldLock } from "@tabler/icons-react";
import type { ReactNode } from "react";

/** Section title and explanation of the data scope choices. */
export function PublishSliceHeading({
  showChartDescription,
}: Readonly<{ showChartDescription: boolean }>): ReactNode {
  return (
    <>
      <Group gap={6} align="center">
        <IconShieldLock size={16} color="var(--mantine-color-blue-7)" />
        <Title order={5} fw={600}>
          <Trans>Data scope</Trans>
        </Title>
      </Group>
      {showChartDescription ? (
        <Text size="xs" c="dimmed">
          <Trans>
            Choose how much of each dataset to publish. The default: "Only
            what's queried": uploads just the columns your visualizations read.
            Widen the scope if you've added viewer-editable filters and want
            viewers to be able to filter beyond your defaults.
          </Trans>
        </Text>
      ) : null}
    </>
  );
}
