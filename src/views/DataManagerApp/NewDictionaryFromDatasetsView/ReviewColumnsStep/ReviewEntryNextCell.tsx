import { useLingui } from "@lingui/react/macro";
import { Table, Text } from "@mantine/core";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import { KeepApartButton } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/KeepApartButton";
import css from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/ReviewColumnsStep.module.css";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { NewDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { Dispatch, ReactNode } from "react";

type Props = {
  entry: DictionaryProposal.Entry;
  explanationId: string;
  dispatch: Dispatch<NewDictionaryAction>;
};

/**
 * Last cell of `ReviewEntryRow`: says what comes next for the entry and
 * offers Keep apart for a guessed merge.
 */
export function ReviewEntryNextCell({
  entry,
  explanationId,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const isCoded = DataDictionary.isCodedKind(entry.kind);

  return (
    <Table.Td>
      <div className={css.reviewEntryLine}>
        <Text size="xs" c="dimmed">
          {isCoded ? t`Map values + describe` : t`Describe`}
        </Text>
      </div>
      <KeepApartButton
        entry={entry}
        explanationId={explanationId}
        dispatch={dispatch}
      />
    </Table.Td>
  );
}
