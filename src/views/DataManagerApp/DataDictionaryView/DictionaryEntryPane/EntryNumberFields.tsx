import { useLingui } from "@lingui/react/macro";
import { Group, NumberInput, Stack, TextInput } from "@mantine/core";
import { findEntryIssue } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntryPane/findEntryIssue";
import { useNumberDraft } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntryPane/useNumberDraft";
import { useDictionaryCopy } from "@/views/DataManagerApp/DataDictionaryView/useDictionaryCopy";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { ReactNode } from "react";

type Props = {
  entry: DataDictionary.EntryDraft;
  issues: readonly DataDictionary.DraftIssue[];
  canEdit: boolean;
  onChange: (changes: Partial<DataDictionary.EntryDraft>) => void;
};

/** The unit and the valid range of a number entry. */
export function EntryNumberFields(props: Readonly<Props>): ReactNode {
  const { entry, issues, canEdit, onChange } = props;
  const { t } = useLingui();
  const copy = useDictionaryCopy();
  const validMin = useNumberDraft(entry.validMin, (number) => {
    onChange({ validMin: number });
  });
  const validMax = useNumberDraft(entry.validMax, (number) => {
    onChange({ validMax: number });
  });
  const rangeIssue = findEntryIssue({
    issues,
    entryId: entry.id,
    types: ["entry_range_invalid"],
  });

  return (
    <Stack gap="xs">
      <TextInput
        label={t`Unit`}
        placeholder={t`For example, years`}
        value={entry.unit}
        disabled={!canEdit}
        onChange={(event) => {
          onChange({ unit: event.currentTarget.value });
        }}
      />
      <Group grow align="flex-start">
        <NumberInput
          label={t`Lowest valid value`}
          value={validMin.value}
          disabled={!canEdit}
          onChange={validMin.onChange}
        />
        <NumberInput
          label={t`Highest valid value`}
          value={validMax.value}
          disabled={!canEdit}
          error={rangeIssue ? copy.describeIssue(rangeIssue) : undefined}
          onChange={validMax.onChange}
        />
      </Group>
    </Stack>
  );
}
