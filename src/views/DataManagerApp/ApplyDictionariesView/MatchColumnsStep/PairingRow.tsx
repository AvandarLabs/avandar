import { Table } from "@mantine/core";
import { ColumnNameCell } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ColumnNameCell";
import css from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchColumnsStep.module.css";
import { PairingCell } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingCell";
import { PairingValuesCell } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingValuesCell";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type {
  ApplyDictionariesAction,
  ApplyDictionariesState,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { Dispatch, ReactNode } from "react";

type Props = {
  row: ApplyColumnRow;
  dictionaries: ReadonlyArray<Pick<DataDictionary.T, "id" | "name">>;
  state: ApplyDictionariesState;
  copy: ConversionCopy;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/** One column row in PairingTable with one cell per dictionary in use. */
export function PairingRow(props: Readonly<Props>): ReactNode {
  const { row, state, dispatch } = props;
  const columnId = row.column.id;
  const nameId = `apply-column-${columnId}`;
  const pick = state.picks[columnId];
  return (
    <Table.Tr
      className={css.matchColumnsRow}
      data-selected={state.selectedColumnId === columnId}
    >
      <Table.Td>
        <ColumnNameCell
          row={row}
          nameId={nameId}
          isSelected={state.selectedColumnId === columnId}
          onSelect={() => {
            dispatch({ type: "select_column", columnId });
          }}
        />
      </Table.Td>
      {props.dictionaries.map((dictionary) => {
        return (
          <Table.Td key={dictionary.id}>
            <PairingCell
              row={row}
              dictionaryId={dictionary.id}
              nameId={nameId}
              pick={pick}
              dispatch={dispatch}
            />
          </Table.Td>
        );
      })}
      <Table.Td>
        <PairingValuesCell
          columnId={columnId}
          nameId={nameId}
          pick={pick}
          copy={props.copy}
          dispatch={dispatch}
        />
      </Table.Td>
    </Table.Tr>
  );
}
