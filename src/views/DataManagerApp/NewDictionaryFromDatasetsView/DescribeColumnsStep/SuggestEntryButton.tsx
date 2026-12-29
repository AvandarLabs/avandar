import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useState } from "react";
import { hasWrittenDescription } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/describeEntriesHelpers";
import { SuggestEntryConfirmDropdown } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/SuggestEntryConfirmDropdown";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { SuggestDescriptionsOptions } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import type { ReactNode } from "react";

type Props = {
  entry: DictionaryProposal.Entry;
  /** This entry's suggestion is waiting for the model. */
  isPending: boolean;
  /** Suggestions are off, or one is running, so none can start now. */
  isOff: boolean;
  onSuggest: (options: SuggestDescriptionsOptions) => void;
};

function useSuggestEntryState({
  entry,
  onSuggest,
}: {
  entry: DictionaryProposal.Entry;
  onSuggest: Props["onSuggest"];
}) {
  const [isConfirming, setIsConfirming] = useState(false);
  const suggest = (): void => {
    setIsConfirming(false);
    onSuggest({ entryKeys: [entry.key], rewritableEntryKeys: [entry.key] });
  };
  const onTriggerClick = (): void => {
    if (hasWrittenDescription(entry)) {
      setIsConfirming(true);
    } else {
      suggest();
    }
  };
  return { isConfirming, setIsConfirming, suggest, onTriggerClick };
}

/**
 * Suggests a description for one entry. An empty box fills right away. When
 * the user has written something, a short note first says the suggestion
 * uses it and may rewrite it, and waits for them to confirm.
 */
export function SuggestEntryButton(props: Readonly<Props>): ReactNode {
  const { entry, isPending, isOff, onSuggest } = props;
  const { t } = useLingui();
  const entryName = entry.name;
  const state = useSuggestEntryState({ entry, onSuggest });

  return (
    <Popover
      opened={state.isConfirming}
      onChange={state.setIsConfirming}
      position="bottom-end"
      trapFocus
      returnFocus
      withArrow
    >
      <Popover.Target>
        <Button
          variant="default"
          size="compact-sm"
          leftSection={<IconSparkles size={14} aria-hidden />}
          aria-label={t`Suggest a description for ${entryName}`}
          loading={isPending}
          disabled={isOff && !isPending}
          onClick={state.onTriggerClick}
        >
          <Trans>Suggest</Trans>
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <SuggestEntryConfirmDropdown
          onCancel={() => {
            state.setIsConfirming(false);
          }}
          onConfirm={state.suggest}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
