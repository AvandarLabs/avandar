import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { toColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDefaults/applyDefaults";
import { isSamePick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import { MatchPickButton } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchPickButton";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch";
import type {
  ApplyDictionariesAction,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { Dispatch, ReactNode } from "react";

type Props = {
  row: ApplyColumnRow;
  dictionaryId: DataDictionary.Id;
  nameId: string;
  pick: ColumnPick | undefined;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/**
 * The match a dictionary's cell shows: the column's pick when it comes from
 * this dictionary, so a picked entry is never hidden behind a better-ranked
 * one, else the dictionary's best match.
 */
function _findCellMatch(
  props: Readonly<Props>,
): DictionaryMatch.T | undefined {
  const matches = props.row.matches.filter((match) => {
    return match.dictionaryId === props.dictionaryId;
  });
  return (
    matches.find((match) => {
      return isSamePick(props.pick, toColumnPick(match));
    }) ?? matches[0]
  );
}

/** One dictionary's match cell inside a row of PairingTable. */
export function PairingCell(props: Readonly<Props>): ReactNode {
  const match = _findCellMatch(props);
  if (!match) {
    return (
      <Text size="sm" c="dimmed">
        <Trans>No match</Trans>
      </Text>
    );
  }
  const columnId = props.row.column.id;
  return (
    <MatchPickButton
      match={match}
      isPicked={isSamePick(props.pick, toColumnPick(match))}
      describedById={props.nameId}
      onPick={() => {
        props.dispatch({
          type: "toggle_pick",
          columnId,
          pick: toColumnPick(match),
        });
      }}
    />
  );
}
