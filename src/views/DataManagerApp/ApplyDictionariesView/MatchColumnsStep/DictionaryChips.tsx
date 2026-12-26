import { Trans } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { AddDictionaryMenu } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/AddDictionaryMenu";
import { DictionaryChip } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/DictionaryChip";
import css from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchColumnsStep.module.css";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { ReactNode } from "react";

type Props = {
  dictionaryIds: readonly DataDictionary.Id[];
  /** Every dictionary in the workspace. */
  dictionaries: readonly DataDictionary.T[];
  onAdd: (dictionaryId: DataDictionary.Id) => void;
  onRemove: (dictionaryId: DataDictionary.Id) => void;
  /** Controls on the band's trailing edge, such as Convert all. */
  end?: ReactNode;
};

/**
 * The dictionaries the columns are matched against, each removable, and a
 * menu to add another.
 */
export function DictionaryChips({
  dictionaryIds,
  dictionaries,
  onAdd,
  onRemove,
  end,
}: Readonly<Props>): ReactNode {
  const available = dictionaries.filter((dictionary) => {
    return !dictionaryIds.includes(dictionary.id);
  });
  return (
    <Group
      gap="sm"
      justify="space-between"
      wrap="nowrap"
      className={css.matchColumnsChips}
    >
      <Group gap="xs">
        <Text size="sm" c="dimmed">
          <Trans>Using</Trans>
        </Text>
        {dictionaryIds.map((dictionaryId) => {
          const name =
            dictionaries.find((dictionary) => {
              return dictionary.id === dictionaryId;
            })?.name ?? "";
          return (
            <DictionaryChip
              key={dictionaryId}
              name={name}
              onRemove={() => {
                onRemove(dictionaryId);
              }}
            />
          );
        })}
        {available.length > 0 ? (
          <AddDictionaryMenu available={available} onAdd={onAdd} />
        ) : null}
      </Group>
      {end}
    </Group>
  );
}
