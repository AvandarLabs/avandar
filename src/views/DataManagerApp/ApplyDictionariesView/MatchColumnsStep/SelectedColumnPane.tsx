import { useLingui } from "@lingui/react/macro";
import { ColumnPane } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ColumnPane";
import type {
  ApplyDictionariesAction,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { Dispatch, ReactNode } from "react";

type Props = {
  row: ApplyColumnRow;
  pick: ColumnPick | undefined;
  lookups: ApplyLookups;
  copy: ConversionCopy;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/** The selected column's pane, in the view's side panel. */
export function SelectedColumnPane(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <section aria-label={t`Selected column`}>
      <ColumnPane
        row={props.row}
        pick={props.pick}
        lookups={props.lookups}
        copy={props.copy}
        dispatch={props.dispatch}
      />
    </section>
  );
}
