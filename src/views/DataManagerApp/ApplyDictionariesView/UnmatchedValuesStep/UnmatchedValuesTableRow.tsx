import { useLingui } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { ResolutionControl } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/ResolutionControl";
import type {
  ApplyDictionariesAction,
  ValueResolution,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { Dispatch, ReactNode } from "react";

type Props = {
  row: UnmatchedRow;
  resolution: ValueResolution | undefined;
  canEditDictionaries: boolean;
  conflict: AddedCodeConflict | undefined;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/** One row in UnmatchedValuesTable for a value and its resolution control. */
export function UnmatchedValuesTableRow(props: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const { column, item } = props.row;
  return (
    <Table.Tr>
      <Table.Td>{column.name}</Table.Td>
      <Table.Td fw={600}>{item.value}</Table.Td>
      <Table.Td ta="end">{i18n.number(item.rowCount)}</Table.Td>
      <Table.Td>
        <ResolutionControl
          row={props.row}
          resolution={props.resolution}
          canEditDictionaries={props.canEditDictionaries}
          conflict={props.conflict}
          dispatch={props.dispatch}
        />
      </Table.Td>
    </Table.Tr>
  );
}
