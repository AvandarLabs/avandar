import { propEq } from "@avandar/utils";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { MatchColumnsChips } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchColumnsChips";
import { MatchColumnsFooter } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchColumnsFooter";
import css from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchColumnsStep.module.css";
import { PairingColumn } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingColumn";
import { SelectedColumnPane } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/SelectedColumnPane";
import { useConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type {
  ApplyColumnRow,
  ApplyFlow,
} from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  flow: ApplyFlow;
  dataset: Dataset.T;
  dictionaries: readonly DataDictionary.T[];
  lookups: ApplyLookups;
  summary: string;
  /** The preview drawer, between the body and the footer. */
  preview: ReactNode;
};

function _getDictionariesInUse(props: Readonly<Props>): DataDictionary.T[] {
  return (props.flow.state.dictionaryIds ?? []).flatMap((dictionaryId) => {
    const dictionary = props.dictionaries.find(propEq("id", dictionaryId));
    return dictionary ? [dictionary] : [];
  });
}

/** The rows the table shows: matched ones, then unmatched when shown. */
function _getShownRows(flow: ApplyFlow): readonly ApplyColumnRow[] {
  return flow.state.isShowingUnmatched
    ? [...flow.rows, ...flow.unmatchedRows]
    : flow.rows;
}

/**
 * The Match columns step: the dictionaries in use and Convert all, one row
 * per matched column with its picks and Values chip, and the selected
 * column's pane with how its dictionary is applied.
 */
export function MatchColumnsStep(props: Readonly<Props>): ReactNode {
  const { state, dispatch } = props.flow;
  const inUse = _getDictionariesInUse(props);
  const rows = _getShownRows(props.flow);
  const selected = rows.find((row) => {
    return row.column.id === state.selectedColumnId;
  });
  const copy = useConversionCopy({
    datasetName: props.dataset.name,
    targets: props.flow.targets,
  });
  return (
    <>
      <MatchColumnsChips
        flow={props.flow}
        dictionaries={props.dictionaries}
        copy={copy}
      />
      <AppViewBody
        className={css.matchColumnsBody}
        rail={
          selected ? (
            <SelectedColumnPane
              row={selected}
              pick={state.picks[selected.column.id]}
              lookups={props.lookups}
              copy={copy}
              dispatch={dispatch}
            />
          ) : undefined
        }
      >
        <PairingColumn
          flow={props.flow}
          inUse={inUse}
          rows={rows}
          copy={copy}
        />
      </AppViewBody>
      {props.preview}
      <MatchColumnsFooter summary={props.summary} dispatch={dispatch} />
    </>
  );
}
