import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { DescribeColumnsFooter } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeColumnsFooter";
import { DescribeEntriesSection } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeEntriesSection";
import { NothingToDescribe } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/NothingToDescribe";
import type { NewDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { DictionarySuggestionAvailability } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useDictionarySuggestions/useDictionarySuggestions";
import type {
  DescriptionSuggestionProgress,
  DescriptionSuggestionStatus,
  SuggestDescriptionsOptions,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import type { Dispatch, ReactNode } from "react";

type Props = {
  proposal: DictionaryProposal.T;
  suggestionAvailability: DictionarySuggestionAvailability;
  /** Back goes to Map values when there were values to map, else Review. */
  hasValuesToMap: boolean;
  statusByEntryKey: ReadonlyMap<string, DescriptionSuggestionStatus>;
  /** A run of suggestions is going, so no other can start. */
  isSuggesting: boolean;
  /** Set only while a run of several entries is going. */
  progress: DescriptionSuggestionProgress | undefined;
  dispatch: Dispatch<NewDictionaryAction>;
  onSuggest: (options: SuggestDescriptionsOptions) => void;
};

/**
 * The fourth step of learning a dictionary: a description for every included
 * entry, including the ones with no value list to map. Each entry has its
 * own Suggest button, and Suggest all fills the rest. Descriptions can be
 * left empty and written on the dictionary later.
 */
export function DescribeColumnsStep(props: Readonly<Props>): ReactNode {
  const { proposal, suggestionAvailability, isSuggesting } = props;
  const entries = proposal.entries.filter((entry) => {
    return entry.isIncluded;
  });
  const isSingleDataset =
    DictionaryProposal.getDatasetIds(proposal).length === 1;
  const isSuggestOff =
    suggestionAvailability === "unavailable" ||
    suggestionAvailability === "declined" ||
    isSuggesting;

  return (
    <>
      <AppViewBody>
        {entries.length === 0 ? (
          <NothingToDescribe />
        ) : (
          <DescribeEntriesSection
            entries={entries}
            isSingleDataset={isSingleDataset}
            suggestionAvailability={suggestionAvailability}
            isSuggestOff={isSuggestOff}
            statusByEntryKey={props.statusByEntryKey}
            progress={props.progress}
            dispatch={props.dispatch}
            onSuggest={props.onSuggest}
          />
        )}
      </AppViewBody>
      <DescribeColumnsFooter
        hasValuesToMap={props.hasValuesToMap}
        hasIncludedEntry={entries.length > 0}
        dispatch={props.dispatch}
      />
    </>
  );
}
