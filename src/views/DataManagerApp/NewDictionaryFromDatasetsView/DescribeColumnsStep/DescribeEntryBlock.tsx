import { useLingui } from "@lingui/react/macro";
import { Stack, Text, Textarea } from "@mantine/core";
import { useId } from "react";
import css from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeColumnsStep.module.css";
import { DescribeEntryHeader } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeEntryHeader";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { NewDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type {
  DescriptionSuggestionStatus,
  SuggestDescriptionsOptions,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import type { Dispatch, ReactNode } from "react";

type Props = {
  entry: DictionaryProposal.Entry;
  /** One dataset needs no dataset names after each column. */
  isSingleDataset: boolean;
  status: DescriptionSuggestionStatus | undefined;
  /** Suggestions are off, or one is running, so none can start now. */
  isSuggestOff: boolean;
  dispatch: Dispatch<NewDictionaryAction>;
  onSuggest: (options: SuggestDescriptionsOptions) => void;
};

function _dispatchEntryDescription({
  dispatch,
  entryKey,
  description,
}: {
  dispatch: Dispatch<NewDictionaryAction>;
  entryKey: string;
  description: string;
}): void {
  dispatch({ type: "set_entry_description", entryKey, description });
}

/**
 * One entry on the Describe columns step: its name, where its column came
 * from, its kind, a few of the values it holds, and a box for its
 * description with its own Suggest button. A suggested description says so
 * until the user edits it, and a suggestion that did not come back says so
 * on the entry.
 */
export function DescribeEntryBlock(props: Readonly<Props>): ReactNode {
  const { entry, status, dispatch } = props;
  const { t } = useLingui();
  const nameId = useId();
  const helpText = entry.isDescriptionSuggested
    ? t`Suggested from the column. Edit it or keep it.`
    : undefined;

  return (
    <li className={css.describeEntry}>
      <Stack gap="xs" role="group" aria-labelledby={nameId}>
        <DescribeEntryHeader
          entry={entry}
          nameId={nameId}
          isSingleDataset={props.isSingleDataset}
          status={status}
          isSuggestOff={props.isSuggestOff}
          onSuggest={props.onSuggest}
        />
        <Textarea
          aria-label={t`Description of ${entry.name}`}
          description={helpText}
          inputWrapperOrder={["input", "description"]}
          autosize
          minRows={2}
          maxRows={10}
          value={entry.description}
          onChange={(event) => {
            _dispatchEntryDescription({
              dispatch,
              entryKey: entry.key,
              description: event.currentTarget.value,
            });
          }}
        />
        <div aria-live="polite">
          {status === "failed" ? (
            <Text size="xs" c="dimmed">
              {t`The suggestion did not come back. Try again or write it yourself.`}
            </Text>
          ) : null}
        </div>
      </Stack>
    </li>
  );
}
