import { Trans } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useState } from "react";
import { hasWrittenDescription } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/describeEntriesHelpers";
import { SuggestAllConfirmDropdown } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/SuggestAllConfirmDropdown";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { SuggestDescriptionsOptions } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import type { ReactNode } from "react";

type Props = {
  /** The included entries, in the order they are listed. */
  entries: readonly DictionaryProposal.Entry[];
  /** Suggestions are off, or one is running, so none can start now. */
  isOff: boolean;
  onSuggest: (options: SuggestDescriptionsOptions) => void;
};

function _buildEntryKeysToSend({
  entries,
  rewritableEntryKeys,
}: {
  entries: readonly DictionaryProposal.Entry[];
  rewritableEntryKeys: readonly string[];
}): string[] {
  return entries
    .filter((entry) => {
      return (
        !hasWrittenDescription(entry) || rewritableEntryKeys.includes(entry.key)
      );
    })
    .map((entry) => {
      return entry.key;
    });
}

function _toEntryKeys(entries: readonly DictionaryProposal.Entry[]): string[] {
  return entries.map((entry) => {
    return entry.key;
  });
}

function _toggleRewritableKey({
  current,
  entryKey,
  isChecked,
}: {
  current: readonly string[];
  entryKey: string;
  isChecked: boolean;
}): string[] {
  return isChecked
    ? [...current, entryKey]
    : current.filter((key) => {
        return key !== entryKey;
      });
}

function useSuggestAllState({
  entries,
  onSuggest,
}: {
  entries: readonly DictionaryProposal.Entry[];
  onSuggest: Props["onSuggest"];
}) {
  const writtenEntries = entries.filter(hasWrittenDescription);
  const [isConfirming, setIsConfirming] = useState(false);
  const [rewritableKeys, setRewritableKeys] = useState<readonly string[]>([]);
  const suggest = (rewritableEntryKeys: readonly string[]): void => {
    setIsConfirming(false);
    onSuggest({
      entryKeys: _buildEntryKeysToSend({ entries, rewritableEntryKeys }),
      rewritableEntryKeys,
    });
  };
  const onTriggerClick = (): void => {
    if (writtenEntries.length === 0) {
      suggest([]);
      return;
    }
    setRewritableKeys(_toEntryKeys(writtenEntries));
    setIsConfirming(true);
  };
  return {
    writtenEntries,
    isConfirming,
    setIsConfirming,
    rewritableKeys,
    entryCountToSend:
      entries.length - writtenEntries.length + rewritableKeys.length,
    onTriggerClick,
    onToggleKey: (entryKey: string, isChecked: boolean) => {
      setRewritableKeys((current) => {
        return _toggleRewritableKey({ current, entryKey, isChecked });
      });
    },
    onConfirm: () => {
      suggest(rewritableKeys);
    },
  };
}

/**
 * Suggests a description for every included entry. When none has a
 * description it runs right away. When some do, a small confirm lists them
 * with checkboxes: checked ones may be rewritten, unchecked ones are not
 * sent. Empty entries are always filled.
 */
export function SuggestAllButton({
  entries,
  isOff,
  onSuggest,
}: Readonly<Props>): ReactNode {
  const state = useSuggestAllState({ entries, onSuggest });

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
          disabled={isOff || entries.length === 0}
          onClick={state.onTriggerClick}
        >
          <Trans>Suggest all</Trans>
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <SuggestAllConfirmDropdown
          writtenEntries={state.writtenEntries}
          rewritableKeys={state.rewritableKeys}
          entryCountToSend={state.entryCountToSend}
          onToggleKey={state.onToggleKey}
          onCancel={() => {
            state.setIsConfirming(false);
          }}
          onConfirm={state.onConfirm}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
