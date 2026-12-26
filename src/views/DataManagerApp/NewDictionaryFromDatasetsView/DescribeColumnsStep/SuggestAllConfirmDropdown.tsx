import { Trans } from "@lingui/react/macro";
import { Button, Checkbox, Group, Stack, Text } from "@mantine/core";
import css from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeColumnsStep.module.css";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { ReactNode } from "react";

type Props = {
  writtenEntries: readonly DictionaryProposal.Entry[];
  rewritableKeys: readonly string[];
  entryCountToSend: number;
  onToggleKey: (entryKey: string, isChecked: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Confirmation popover body rendered by `SuggestAllButton` when some entries
 * already have a typed description.
 */
export function SuggestAllConfirmDropdown(props: Readonly<Props>): ReactNode {
  const { writtenEntries, rewritableKeys, entryCountToSend } = props;

  return (
    <Stack gap="sm" className={css.describeConfirm}>
      <Text size="sm">
        <Trans>
          Some columns already have a description. Checked ones may be
          rewritten, using what you wrote. Uncheck any you want to keep as they
          are.
        </Trans>
      </Text>
      <Stack gap="xs" className={css.describeConfirmEntries}>
        {writtenEntries.map((entry) => {
          return (
            <Checkbox
              key={entry.key}
              label={entry.name}
              checked={rewritableKeys.includes(entry.key)}
              onChange={(event) => {
                props.onToggleKey(entry.key, event.currentTarget.checked);
              }}
            />
          );
        })}
      </Stack>
      <Group gap="xs" justify="flex-end">
        <Button variant="default" size="compact-sm" onClick={props.onCancel}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          size="compact-sm"
          disabled={entryCountToSend === 0}
          onClick={props.onConfirm}
        >
          {rewritableKeys.length > 0 ? (
            <Trans>Suggest and rewrite</Trans>
          ) : (
            <Trans>Suggest</Trans>
          )}
        </Button>
      </Group>
    </Stack>
  );
}
