import { Trans } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  isQueriedOnlyDisabled: boolean;
  onSelectAll: () => void;
  onSelectQueried: () => void;
};

/** Header row with quick column-selection actions for a published slice. */
export function ColumnPickerHeader(props: Readonly<Props>): ReactNode {
  return (
    <Group justify="space-between" align="end">
      <Text size="sm" fw={500}>
        <Trans>Columns</Trans>
      </Text>
      <Group gap="xs">
        <Button size="compact-xs" variant="subtle" onClick={props.onSelectAll}>
          <Trans>Select all</Trans>
        </Button>
        <Button
          size="compact-xs"
          variant="subtle"
          onClick={props.onSelectQueried}
          disabled={props.isQueriedOnlyDisabled}
        >
          <Trans>Just what's queried</Trans>
        </Button>
      </Group>
    </Group>
  );
}
