import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import css from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeColumnsStep.module.css";
import type { ReactNode } from "react";

type Props = {
  onCancel: () => void;
  onConfirm: () => void;
};

/** Rewrite confirmation popover body rendered by `SuggestEntryButton`. */
export function SuggestEntryConfirmDropdown({
  onCancel,
  onConfirm,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="sm" className={css.describeConfirm}>
      <Text size="sm">
        <Trans>The suggestion uses what you wrote and may rewrite it.</Trans>
      </Text>
      <Group gap="xs" justify="flex-end">
        <Button variant="default" size="compact-sm" onClick={onCancel}>
          <Trans>Cancel</Trans>
        </Button>
        <Button size="compact-sm" onClick={onConfirm}>
          <Trans>Suggest and rewrite</Trans>
        </Button>
      </Group>
    </Stack>
  );
}
