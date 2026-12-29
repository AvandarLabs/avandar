import { Stack } from "@mantine/core";
import { AppliedFromSummary } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/AppliedFromSummary";
import { CodedEntryDetails } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/CodedEntryDetails";
import { DescriptionOnlyDetails } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/DescriptionOnlyDetails";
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
  pick: ColumnPick;
  lookups: ApplyLookups;
  copy: ConversionCopy;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/**
 * What applying the picked entry does to a column: where it comes from,
 * whether its values convert or stay as they are, and what each value in
 * the column means or becomes.
 */
export function PickedEntryDetails(props: Readonly<Props>): ReactNode {
  const { pick, lookups } = props;
  const entry = lookups.entries.get(pick.entryId);
  const codeList = pick.codeListId
    ? lookups.codeLists.get(pick.codeListId)
    : undefined;
  return (
    <Stack gap="md">
      <AppliedFromSummary
        dictionaryName={lookups.dictionaryNames.get(pick.dictionaryId) ?? ""}
        entryName={entry?.name ?? ""}
        codeListName={codeList?.name}
      />
      {codeList ? (
        <CodedEntryDetails
          row={props.row}
          pick={pick}
          copy={props.copy}
          codeList={codeList}
          dispatch={props.dispatch}
        />
      ) : (
        <DescriptionOnlyDetails description={entry?.description} />
      )}
    </Stack>
  );
}
