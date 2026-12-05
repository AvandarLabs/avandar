import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { toColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDefaults/applyDefaults";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch";
import type {
  ApplyDictionariesAction,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { Dispatch, ReactNode } from "react";

type Props = {
  row: ApplyColumnRow;
  options: Array<{ value: string; label: string }>;
  pick: ColumnPick | undefined;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

function _toKey(
  match: Pick<DictionaryMatch.T, "dictionaryId" | "entryId">,
): string {
  return `${match.dictionaryId}:${match.entryId}`;
}

/** The Select that picks a column's entry from every match. */
export function PairingMatchSelect(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { row, dispatch } = props;
  const columnId = row.column.id;
  const columnName = row.column.name;
  return (
    <Select
      aria-label={t`Entry to apply to ${columnName}`}
      data={props.options}
      value={props.pick ? _toKey(props.pick) : ""}
      allowDeselect={false}
      onChange={(value) => {
        const match = row.matches.find((candidate) => {
          return _toKey(candidate) === value;
        });
        dispatch({
          type: "set_pick",
          columnId,
          pick: match ? toColumnPick(match) : undefined,
        });
      }}
    />
  );
}
