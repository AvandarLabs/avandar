import { Trans } from "@lingui/react/macro";
import { Table, Text, UnstyledButton } from "@mantine/core";
import css from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntriesTab/DictionaryEntriesTab.module.css";
import { DictionaryEntryAliasesCell } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntriesTab/DictionaryEntryAliasesCell";
import { DictionaryEntryKindCell } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntriesTab/DictionaryEntryKindCell";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { ReactNode } from "react";

type Props = {
  entry: DataDictionary.EntryDraft;
  isSelected: boolean;
  listNames: ReadonlyMap<DataDictionaryCodeList.Id, string>;
  /** Values that still need a target value, by code list. */
  unlabeledCounts: ReadonlyMap<DataDictionaryCodeList.Id, number>;
  kindShortLabels: Record<DataDictionaryEntry.Kind, string>;
  onSelect: (entryId: DataDictionaryEntry.Id) => void;
};

/** One selectable row rendered inside `DictionaryEntriesTable`. */
export function DictionaryEntryRow(props: Readonly<Props>): ReactNode {
  const { entry, isSelected, onSelect } = props;

  return (
    <Table.Tr
      className={css.dictionaryEntriesTabRow}
      data-selected={isSelected}
    >
      <Table.Td>
        <UnstyledButton
          fw={500}
          fz="sm"
          aria-current={isSelected || undefined}
          onClick={() => {
            onSelect(entry.id);
          }}
        >
          {entry.name}
        </UnstyledButton>
      </Table.Td>
      <Table.Td>
        <DictionaryEntryAliasesCell columnNames={entry.columnNames} />
      </Table.Td>
      <Table.Td>
        <DictionaryEntryKindCell
          entry={entry}
          listNames={props.listNames}
          unlabeledCounts={props.unlabeledCounts}
          kindShortLabels={props.kindShortLabels}
        />
      </Table.Td>
      <Table.Td>
        <Text
          size="sm"
          lineClamp={2}
          c={entry.description ? undefined : "dimmed"}
        >
          {entry.description || <Trans>No description</Trans>}
        </Text>
      </Table.Td>
    </Table.Tr>
  );
}
