import { ModeChip } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ModeChip";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  ApplyDictionariesAction,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { Dispatch, ReactNode } from "react";

type Props = {
  columnId: DatasetColumn.Id;
  nameId: string;
  pick: ColumnPick | undefined;
  copy: ConversionCopy;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/** A row's Values cell: the mode chip, for a pick with a code list. */
export function PairingValuesCell(props: Readonly<Props>): ReactNode {
  const { columnId, pick } = props;
  if (!pick?.codeListId) {
    return undefined;
  }
  return (
    <ModeChip
      mode={pick.mode}
      nameId={props.nameId}
      copy={props.copy}
      onToggle={() => {
        props.dispatch({
          type: "set_mode",
          columnId,
          mode: pick.mode === "convert" ? "reference" : "convert",
        });
      }}
    />
  );
}
