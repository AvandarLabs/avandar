import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";

type Props = {
  sourceCount: number;
};

/** Header row for a proposed case type draft card. */
export function CaseTypeDraftCardHeader({
  sourceCount,
}: Readonly<Props>): React.ReactNode {
  const { t } = useLingui();
  const sourceCountLabel =
    sourceCount === 0
      ? t`No datasets`
      : sourceCount === 1
        ? t`1 dataset`
        : t`${sourceCount} datasets joined`;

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
