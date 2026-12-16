import { useLingui } from "@lingui/react/macro";
import { Checkbox, Table } from "@mantine/core";
import { useId } from "react";
import { EntryKindSelect } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/EntryKindSelect";
import { EntryNameCell } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/EntryNameCell";
import { EntrySourceCell } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/EntrySourceCell";
import css from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/ReviewColumnsStep.module.css";
import { ReviewEntryNextCell } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/ReviewEntryNextCell";
import { ValuesSeenCell } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/ValuesSeenCell";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { NewDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { Dispatch, ReactNode } from "react";

type Props = {
  entry: DictionaryProposal.Entry;
  sharedWithNames: readonly string[];
  nameIssue: DictionaryProposal.EntryNameIssue | undefined;
  /** One dataset needs no dataset names after each column. */
  isSingleDataset: boolean;
  dispatch: Dispatch<NewDictionaryAction>;
};

/**
 * One proposed entry on the Review step: include it or not, rename it, see
 * where it came from, change its kind, and undo a guessed merge. The last
 * cell says what comes next for it, mapping values and a description, or
 * only a description. Every cell puts its first line on the row's shared
 * center line.
 */
export function ReviewEntryRow(props: Readonly<Props>): ReactNode {
  const { entry, dispatch } = props;
  const { t } = useLingui();
  const explanationId = useId();
  const entryName = entry.name;

  return (
    <Table.Tr className={css.reviewEntryRow} data-included={entry.isIncluded}>
      <Table.Td>
        <div className={css.reviewEntryLine}>
          <Checkbox
            aria-label={t`Include ${entryName}`}
            checked={entry.isIncluded}
            onChange={(event) => {
              dispatch({
                type: "set_entry_included",
                entryKey: entry.key,
                isIncluded: event.currentTarget.checked,
              });
            }}
          />
        </div>
      </Table.Td>
      <EntryNameCell
        entry={entry}
        nameIssue={props.nameIssue}
        explanationId={explanationId}
        dispatch={dispatch}
      />
      <EntrySourceCell entry={entry} isSingleDataset={props.isSingleDataset} />
      <Table.Td>
        <div className={css.reviewEntryLine}>
          <EntryKindSelect entry={entry} dispatch={dispatch} />
        </div>
      </Table.Td>
      <Table.Td>
        <ValuesSeenCell entry={entry} sharedWithNames={props.sharedWithNames} />
      </Table.Td>
      <ReviewEntryNextCell
        entry={entry}
        explanationId={explanationId}
        dispatch={dispatch}
      />
    </Table.Tr>
  );
}
