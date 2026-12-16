import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { getWhatHappens } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/saveRequest";
import { SaveWhatHappensCell } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveWhatHappensCell";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ReactNode } from "react";

type Props = {
  datasetName: string;
  lookups: ApplyLookups;
  isLinkedTarget: boolean;
  column: DatasetColumn.T;
  pick: ColumnPick | undefined;
  existing: DictionaryBinding.T | undefined;
};

/** One row in the save summary table for a column touched by the save. */
export function SaveSummaryRow(props: Readonly<Props>): ReactNode {
  const { column, pick, existing, lookups } = props;
  const dictionaryId = pick?.dictionaryId ?? existing?.dictionaryId;
  const entryId = pick?.entryId ?? existing?.entryId;
  const dictionaryName = dictionaryId
    ? (lookups.dictionaryNames.get(dictionaryId) ?? "")
    : "";
  const entryName = entryId ? (lookups.entries.get(entryId)?.name ?? "") : "";
  return (
    <Table.Tr>
      <Table.Td fw={500}>{column.name}</Table.Td>
      <Table.Td>
        <Trans>
          {dictionaryName} › {entryName}
        </Trans>
      </Table.Td>
      <Table.Td>
        <SaveWhatHappensCell
          happens={getWhatHappens({ pick, existing })}
          pick={pick}
          columnName={column.name}
          datasetName={props.datasetName}
          isLinkedTarget={props.isLinkedTarget}
        />
      </Table.Td>
    </Table.Tr>
  );
}
