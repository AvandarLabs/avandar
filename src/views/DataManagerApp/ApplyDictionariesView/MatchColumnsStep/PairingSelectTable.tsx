import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { PairingSelectRow } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingSelectRow";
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
  dictionaries: ReadonlyArray<Pick<DataDictionary.T, "id" | "name">>;
  state: ApplyDictionariesState;
  copy: ConversionCopy;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/**
 * One row per column with one Select of every match from every dictionary
 * in use. Used with more than three dictionaries, where a column per
 * dictionary would not fit.
 */
export function PairingSelectTable(props: Readonly<Props>): ReactNode {
  return (
    <Table layout="fixed" verticalSpacing="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="22%">
            <Trans>Column in this dataset</Trans>
          </Table.Th>
          <Table.Th>
            <Trans>Apply</Trans>
          </Table.Th>
          <Table.Th w="18%">
            <Trans>Other matches</Trans>
          </Table.Th>
          <Table.Th w="8.5rem">
            <Trans>Values</Trans>
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {props.rows.map((row) => {
          return (
            <PairingSelectRow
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
