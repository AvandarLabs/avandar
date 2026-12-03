import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import css from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeColumnsStep.module.css";
import { DescribeEntryBlock } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeEntryBlock";
import { DescribeSuggestionsNote } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeSuggestionsNote";
import { SuggestAllButton } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/SuggestAllButton";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { NewDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { DictionarySuggestionAvailability } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useDictionarySuggestions/useDictionarySuggestions";
import type {
  DescriptionSuggestionProgress,
  DescriptionSuggestionStatus,
  SuggestDescriptionsOptions,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import type { Dispatch, ReactNode } from "react";

type Props = {
  entries: readonly DictionaryProposal.Entry[];
  isSingleDataset: boolean;
  suggestionAvailability: DictionarySuggestionAvailability;
  isSuggestOff: boolean;
  statusByEntryKey: ReadonlyMap<string, DescriptionSuggestionStatus>;
  progress: DescriptionSuggestionProgress | undefined;
  dispatch: Dispatch<NewDictionaryAction>;
  onSuggest: (options: SuggestDescriptionsOptions) => void;
};

function useProgressText(
  progress: DescriptionSuggestionProgress | undefined,
): string | undefined {
  const { t } = useLingui();
  if (!progress) {
    return undefined;
  }
  const { done: doneCount, total: totalCount } = progress;
  return t`Suggested ${doneCount} of ${totalCount}`;
}

/**
 * Descriptions section listing every included entry inside
 * `DescribeColumnsStep`.
 */
export function DescribeEntriesSection(props: Readonly<Props>): ReactNode {
  const { entries, isSingleDataset, suggestionAvailability, isSuggestOff } =
    props;
  const { t } = useLingui();
  const progressText = useProgressText(props.progress);

  return (
    <AppViewSection
      title={t`Descriptions`}
      meta={plural(entries.length, { one: "# entry", other: "# entries" })}
      actions={
        <SuggestAllButton
          entries={entries}
          isOff={isSuggestOff}
          onSuggest={props.onSuggest}
        />
      }
    >
      <Stack gap="md">
        <DescribeSuggestionsNote availability={suggestionAvailability} />
        <div aria-live="polite">
          {progressText ? (
            <Text size="sm" c="dimmed">
              {progressText}
            </Text>
          ) : null}
        </div>
        <ul className={css.describeEntryList}>
          {entries.map((entry) => {
            return (
              <DescribeEntryBlock
                key={entry.key}
                entry={entry}
                isSingleDataset={isSingleDataset}
                status={props.statusByEntryKey.get(entry.key)}
                isSuggestOff={isSuggestOff}
                dispatch={props.dispatch}
                onSuggest={props.onSuggest}
              />
            );
          })}
        </ul>
      </Stack>
    </AppViewSection>
  );
}
