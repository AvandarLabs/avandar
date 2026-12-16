import { ColumnValuesTable } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ColumnValuesTable";
import { DirectionNote } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/DirectionNote";
import { DirectionSwitch } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/DirectionSwitch";
import { KeepOriginalCheckbox } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/KeepOriginalCheckbox";
import { ModeSwitch } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ModeSwitch";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type {
  ApplyDictionariesAction,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { Dispatch, ReactNode } from "react";

type Props = {
  row: ApplyColumnRow;
  pick: ColumnPick;
  copy: ConversionCopy;
  codeList: DataDictionaryCodeList.T;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/** Conversion mode, direction, value preview, and keep-original controls. */
export function CodedEntryDetails(props: Readonly<Props>): ReactNode {
  const { row, pick, dispatch } = props;
  const columnId = row.column.id;
  const isConverting = pick.mode === "convert";
  const values = row.profile?.values;
  return (
    <>
      <ModeSwitch
        mode={pick.mode}
        copy={props.copy}
        onChange={(mode) => {
          dispatch({ type: "set_mode", columnId, mode });
        }}
      />
      {isConverting ? (
        <DirectionSwitch
          direction={pick.direction}
          isFromData={pick.isDirectionFromData}
          onChange={(direction) => {
            dispatch({ type: "set_direction", columnId, direction });
          }}
        />
      ) : (
        <DirectionNote direction={pick.direction} />
      )}
      {values ? (
        <ColumnValuesTable
          values={values}
          pairs={props.codeList.pairs}
          direction={pick.direction}
          mode={pick.mode}
        />
      ) : null}
      {isConverting ? (
        <KeepOriginalCheckbox
          columnName={row.column.name}
          isChecked={pick.keepsOriginal}
          onChange={(keepsOriginal) => {
            dispatch({ type: "set_keeps_original", columnId, keepsOriginal });
          }}
        />
      ) : null}
    </>
  );
}
