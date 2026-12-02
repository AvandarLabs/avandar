import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { SaveSummaryRow } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveSummaryRow";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ReactNode } from "react";

type Props = {
  datasetName: string;
  columns: readonly DatasetColumn.T[];
  picks: Readonly<Record<string, ColumnPick>>;
  existingBindings: readonly DictionaryBinding.T[];
  lookups: ApplyLookups;
  /** Whether the conversions go to a new linked dataset. */
  isLinkedTarget: boolean;
};

/**
 * One row per column the save touches, in the dataset's order: where its
 * entry comes from and what happens to it. A column losing its dictionary
 * is listed too.
 */
export function SaveSummaryTable(props: Readonly<Props>): ReactNode {
  const existingByColumnId = new Map(
    props.existingBindings.map((binding) => {
      return [binding.datasetColumnId, binding] as const;
    }),
  );
  const touched = props.columns.filter((column) => {
    return (
      props.picks[column.id] !== undefined || existingByColumnId.has(column.id)
    );
  });
  return (
    <Table layout="fixed" verticalSpacing="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="24%">
            <Trans>Column</Trans>
          </Table.Th>
          <Table.Th>
            <Trans>From</Trans>
          </Table.Th>
          <Table.Th>
            <Trans>What happens</Trans>
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {touched.map((column) => {
          return (
            <SaveSummaryRow
              key={column.id}
              datasetName={props.datasetName}
              lookups={props.lookups}
              isLinkedTarget={props.isLinkedTarget}
              column={column}
              pick={props.picks[column.id]}
              existing={existingByColumnId.get(column.id)}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
