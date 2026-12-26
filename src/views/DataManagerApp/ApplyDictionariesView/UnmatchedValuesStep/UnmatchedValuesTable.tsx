import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { UnmatchedValuesTableRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/UnmatchedValuesTableRow";
import type {
  ApplyDictionariesAction,
  ApplyDictionariesState,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { Dispatch, ReactNode } from "react";

type Props = {
  rows: readonly UnmatchedRow[];
  resolutions: ApplyDictionariesState["resolutions"];
  canEditDictionaries: boolean;
  /** Add to list resolutions whose code another adds with another label. */
  addedCodeConflicts: readonly AddedCodeConflict[];
  dispatch: Dispatch<ApplyDictionariesAction>;
};

function _findRowConflict({
  conflicts,
  columnId,
  valueKey,
}: {
  conflicts: readonly AddedCodeConflict[];
  columnId: string;
  valueKey: string;
}): AddedCodeConflict | undefined {
  return conflicts.find((conflict) => {
    return conflict.columnId === columnId && conflict.valueKey === valueKey;
  });
}

/**
 * One row per unmatched value: its column, the value, its rows, and what to
 * do with it.
 */
export function UnmatchedValuesTable(props: Readonly<Props>): ReactNode {
  return (
    <Table layout="fixed" verticalSpacing="sm">
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="16%">
            <Trans>Column</Trans>
          </Table.Th>
          <Table.Th w="16%">
            <Trans>Value</Trans>
          </Table.Th>
          <Table.Th w="8%" ta="end">
            <Trans>Rows</Trans>
          </Table.Th>
          <Table.Th>
            <Trans>What to do</Trans>
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {props.rows.map((row) => {
          const { column, item } = row;
          return (
            <UnmatchedValuesTableRow
              key={`${column.id}:${item.valueKey}`}
              row={row}
              resolution={props.resolutions[column.id]?.[item.valueKey]}
              canEditDictionaries={props.canEditDictionaries}
              conflict={_findRowConflict({
                conflicts: props.addedCodeConflicts,
                columnId: column.id,
                valueKey: item.valueKey,
              })}
              dispatch={props.dispatch}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
