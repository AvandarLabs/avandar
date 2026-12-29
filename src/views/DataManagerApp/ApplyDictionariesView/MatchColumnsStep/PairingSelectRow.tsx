import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Table, Text } from "@mantine/core";
import { ColumnNameCell } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ColumnNameCell";
import css from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchColumnsStep.module.css";
import { PairingMatchSelect } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingMatchSelect";
import { PairingValuesCell } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PairingValuesCell";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch";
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

function _toKey(
  match: Pick<DictionaryMatch.T, "dictionaryId" | "entryId">,
): string {
  return `${match.dictionaryId}:${match.entryId}`;
}

/** The Select's options: Don't apply, then each match, best first. */
function useMatchOptions({
  row,
  dictionaries,
}: {
  row: ApplyColumnRow;
  dictionaries: Props["dictionaries"];
}): Array<{ value: string; label: string }> {
  const { t } = useLingui();
  return [
    { value: "", label: t`Don't apply` },
    ...row.matches.map((match) => {
      const { entryName } = match;
      const codeListText = match.codeListName ?? t`description`;
      const dictionaryName = dictionaries.find((dictionary) => {
        return dictionary.id === match.dictionaryId;
      })?.name;
      return {
        value: _toKey(match),
        label:
          dictionaryName === undefined
            ? t`${entryName} · ${codeListText}`
            : t`${entryName} · ${codeListText} · from ${dictionaryName}`,
      };
    }),
  ];
}

function useOtherMatchesText(row: ApplyColumnRow): string {
  const { t } = useLingui();
  if (row.matches.length === 0) {
    return t`No match`;
  }
  const otherCount = row.matches.length - 1;
  return otherCount === 0
    ? t`Only match`
    : plural(otherCount, { one: "# other match", other: "# other matches" });
}

/** One column row in PairingSelectTable with a combined match select. */
export function PairingSelectRow(props: Readonly<Props>): ReactNode {
  const { row, state, dispatch } = props;
  const columnId = row.column.id;
  const nameId = `apply-column-${columnId}`;
  const isSelected = state.selectedColumnId === columnId;
  const options = useMatchOptions({ row, dictionaries: props.dictionaries });
  const otherMatchesText = useOtherMatchesText(row);
  const pick = state.picks[columnId];
  return (
    <Table.Tr className={css.matchColumnsRow} data-selected={isSelected}>
      <Table.Td>
        <ColumnNameCell
          row={row}
          nameId={nameId}
          isSelected={isSelected}
          onSelect={() => {
            dispatch({ type: "select_column", columnId });
          }}
        />
      </Table.Td>
      <Table.Td>
        <PairingMatchSelect
          row={row}
          options={options}
          pick={pick}
          dispatch={dispatch}
        />
      </Table.Td>
      <Table.Td>
        <Text size="xs" c="dimmed">
          {otherMatchesText}
        </Text>
      </Table.Td>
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
