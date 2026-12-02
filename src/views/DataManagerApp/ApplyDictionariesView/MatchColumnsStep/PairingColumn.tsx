import { Stack } from "@mantine/core";
import { NoDictionaryInUse } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/NoDictionaryInUse";
import { PairingSelectTable } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingSelectTable";
import { PairingTable } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingTable";
import { UnmatchedColumnsToggle } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/UnmatchedColumnsToggle";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type {
  ApplyColumnRow,
  ApplyFlow,
} from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

/** Past this many dictionaries in use, one Select replaces a column each. */
const MAX_DICTIONARY_COLUMNS = 3;

const PAIRING_TABLE_ID = "apply-dictionaries-pairing-table";

type Props = {
  flow: ApplyFlow;
  inUse: readonly DataDictionary.T[];
  rows: readonly ApplyColumnRow[];
  copy: ConversionCopy;
};

/** The pairing table, or the empty state, and the unmatched toggle. */
export function PairingColumn(props: Readonly<Props>): ReactNode {
  const { state, dispatch } = props.flow;
  const Pairing =
    props.inUse.length > MAX_DICTIONARY_COLUMNS
      ? PairingSelectTable
      : PairingTable;
  return (
    <Stack gap="sm" id={PAIRING_TABLE_ID}>
      {props.inUse.length === 0 && props.rows.length === 0 ? (
        <NoDictionaryInUse />
      ) : (
        <Pairing
          rows={props.rows}
          dictionaries={props.inUse}
          state={state}
          copy={props.copy}
          dispatch={dispatch}
        />
      )}
      <UnmatchedColumnsToggle
        count={props.flow.unmatchedRows.length}
        isShowing={state.isShowingUnmatched}
        tableId={PAIRING_TABLE_ID}
        onToggle={() => {
          dispatch({ type: "toggle_unmatched" });
        }}
      />
    </Stack>
  );
}
