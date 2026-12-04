import { useLingui } from "@lingui/react/macro";
import { Combobox, ScrollArea } from "@mantine/core";
import { ChatContextPickerGroups } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextPickerGroups";
import { ChatContextPickerSearchStatus } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextPickerSearchStatus";
import type { PickerState } from "@/components/ChatPanel/ChatThread/ChatContextTray/useChatContextPickerState";
import type { ReactNode } from "react";

/** How tall the list of choices grows before it scrolls. */
const OPTIONS_MAX_HEIGHT = 320;

type DropdownProps = {
  state: PickerState;
  attachedKeys: ReadonlySet<string>;
  onEscape: () => void;
};

/**
 * The search box, the groups of choices, and after the list, the search's
 * status, kept out of the listbox so it holds only groups and options.
 */
export function ChatContextPickerDropdown({
  state,
  attachedKeys,
  onEscape,
}: DropdownProps): ReactNode {
  const { t } = useLingui();
  const { listing, search } = state;
  return (
    <Combobox.Dropdown>
      <Combobox.Search
        value={state.query}
        placeholder={t`Search dashboards, datasets, maps...`}
        aria-label={t`Search dashboards, datasets, maps...`}
        onChange={(event) => {
          state.setQuery(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onEscape();
          }
        }}
      />
      <Combobox.Options id={state.listId} aria-label={t`Add context`}>
        <ScrollArea.Autosize mah={OPTIONS_MAX_HEIGHT} type="scroll">
          <ChatContextPickerGroups
            listing={listing}
            attachedKeys={attachedKeys}
            hasQuery={state.hasQuery}
            hasOpenablePageRefs={state.hasOpenablePageRefs}
            onPageRefLockedChange={state.setPageRefLocked}
          />
        </ScrollArea.Autosize>
      </Combobox.Options>
      <ChatContextPickerSearchStatus
        isSearching={search.isSearching}
        searchFailed={search.searchFailed}
        hasResults={listing.results.length > 0}
        hasOtherOptions={state.hasOpenablePageRefs}
      />
    </Combobox.Dropdown>
  );
}
