import { Group, Stack, Text } from "@mantine/core";
import { useDictionaryCopy } from "@/views/DataManagerApp/DataDictionaryView/useDictionaryCopy";
import { SuggestEntryButton } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/SuggestEntryButton";
import { buildEntrySourcesText } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/reviewEntriesHelpers";
import { useValuesSeenSummary } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/useValuesSeenSummary";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type {
  DescriptionSuggestionStatus,
  SuggestDescriptionsOptions,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import type { ReactNode } from "react";

type Props = {
  entry: DictionaryProposal.Entry;
  nameId: string;
  isSingleDataset: boolean;
  status: DescriptionSuggestionStatus | undefined;
  isSuggestOff: boolean;
  onSuggest: (options: SuggestDescriptionsOptions) => void;
};

/**
 * Heading, source metadata, sample values, and Suggest button for
 * `DescribeEntryBlock`.
 */
export function DescribeEntryHeader({
  entry,
  nameId,
  isSingleDataset,
  status,
  isSuggestOff,
  onSuggest,
}: Readonly<Props>): ReactNode {
  const copy = useDictionaryCopy();
  const valuesSeen = useValuesSeenSummary(entry);
  const sources = buildEntrySourcesText(entry, isSingleDataset);

  return (
    <Group justify="space-between" align="flex-start" wrap="nowrap">
      <Stack gap="xxs" miw={0}>
        <Text component="h5" id={nameId} fw={600} m={0} lh={1.4}>
          {entry.name}
        </Text>
        <Text size="xs" c="dimmed">
          {copy.kindShortLabels[entry.kind]} · {sources}
        </Text>
        <Text size="xs" c="dimmed" lineClamp={2}>
          {valuesSeen}
        </Text>
      </Stack>
      <SuggestEntryButton
        entry={entry}
        isPending={status === "pending"}
        isOff={isSuggestOff}
        onSuggest={onSuggest}
      />
    </Group>
  );
}
