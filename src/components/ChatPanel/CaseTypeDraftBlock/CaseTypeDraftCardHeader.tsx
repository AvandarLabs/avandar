import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";

type Props = {
  sourceGroups: readonly unknown[];
};

/** Header row for a proposed case type draft card. */
export function CaseTypeDraftCardHeader({
  sourceGroups,
}: Readonly<Props>): React.ReactNode {
  const { t } = useLingui();
  const sourceCountLabel =
    sourceGroups.length === 0
      ? t`No datasets`
      : sourceGroups.length === 1
        ? t`1 dataset`
        : t`${sourceGroups.length} datasets joined`;

  return (
    <Group gap="xs" align="center">
      <IconSparkles size={16} color="var(--mantine-color-blue-6)" />
      <Text size="sm" fw={600}>
        <Trans>Draft case type</Trans>
      </Text>
      <Text size="xs" c="dimmed">
        {sourceCountLabel}
      </Text>
    </Group>
  );
}
