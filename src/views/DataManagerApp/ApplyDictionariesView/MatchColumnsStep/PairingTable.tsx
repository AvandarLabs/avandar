import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { PairingRow } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingRow";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type {
  ApplyDictionariesAction,
  ApplyDictionariesState,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { Dispatch, ReactNode } from "react";

type Props = {
  rows: readonly ApplyColumnRow[];
  /** The dictionaries in use, one table column each. */
  dictionaries: ReadonlyArray<Pick<DataDictionary.T, "id" | "name">>;
  state: ApplyDictionariesState;
  copy: ConversionCopy;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/**
 * One row per column and one column per dictionary in use, each cell that
 * dictionary's best match for the column. Used with three dictionaries or
 * fewer.
 */
export function PairingTable(props: Readonly<Props>): ReactNode {
  return (
    <Table layout="fixed" verticalSpacing="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="22%">
            <Trans>Column in this dataset</Trans>
          </Table.Th>
          {props.dictionaries.map((dictionary) => {
            return <Table.Th key={dictionary.id}>{dictionary.name}</Table.Th>;
          })}
          <Table.Th w="8.5rem">
            <Trans>Values</Trans>
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {props.rows.map((row) => {
          return (
            <PairingRow
              key={row.column.id}
              row={row}
              dictionaries={props.dictionaries}
              state={props.state}
              copy={props.copy}
              dispatch={props.dispatch}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
