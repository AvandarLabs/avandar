import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { DictionaryEntryRow } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntriesTab/DictionaryEntryRow";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { ReactNode } from "react";

type Props = {
  rows: readonly DataDictionary.EntryDraft[];
  selectedId: DataDictionaryEntry.Id | undefined;
  listNames: ReadonlyMap<DataDictionaryCodeList.Id, string>;
  /** Values that still need a target value, by code list. */
  unlabeledCounts: ReadonlyMap<DataDictionaryCodeList.Id, number>;
  kindShortLabels: Record<DataDictionaryEntry.Kind, string>;
  onSelect: (entryId: DataDictionaryEntry.Id) => void;
};

/** One row per entry. Selecting a row opens it in the entry pane. */
export function DictionaryEntriesTable({
  rows,
  selectedId,
  listNames,
  unlabeledCounts,
  kindShortLabels,
  onSelect,
}: Readonly<Props>): ReactNode {
  return (
    <Table highlightOnHover layout="fixed" verticalSpacing="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="24%">
            <Trans>Entry</Trans>
          </Table.Th>
          <Table.Th w="26%">
            <Trans>Also matches columns named</Trans>
          </Table.Th>
          <Table.Th w="22%">
            <Trans>Kind and values</Trans>
          </Table.Th>
          <Table.Th w="28%">
            <Trans>Description</Trans>
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((entry) => {
          return (
            <DictionaryEntryRow
              key={entry.id}
              entry={entry}
              isSelected={entry.id === selectedId}
              listNames={listNames}
              unlabeledCounts={unlabeledCounts}
              kindShortLabels={kindShortLabels}
              onSelect={onSelect}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
