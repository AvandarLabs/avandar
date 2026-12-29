import { useCombobox } from "@mantine/core";
import { useCallback, useEffect, useId, useState } from "react";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { useChatContextPageRefs } from "@/components/ChatPanel/ChatThread/ChatContextTray/useChatContextPageRefs";
import { useChatContextSearch } from "@/components/ChatPanel/ChatThread/ChatContextTray/useChatContextSearch";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { GadgetSearchResult } from "@/clients/gadgets/searchGadgets/searchGadgets";
import type { ComboboxStore } from "@mantine/core";
import { prop } from "@avandar/utils";

/** Public type for picker listing. */
export type PickerListing = {
  pageRefs: readonly Gadget.Ref[];
  results: readonly GadgetSearchResult[];
  refsByKey: ReadonlyMap<string, Gadget.Ref>;
};

/** Public type for picker state. */
export type PickerState = {
  combobox: ComboboxStore;

  /** Set on the list of choices, so the button can point at it. */
  listId: string;

  /** Whether any listed page item is one the user can open. */
  hasOpenablePageRefs: boolean;
  setPageRefLocked: (key: string, isLocked: boolean) => void;
  query: string;
  setQuery: (query: string) => void;
  hasQuery: boolean;
  listing: PickerListing;
  search: ReturnType<typeof useChatContextSearch>;
};

/**
 * What the picker lists: this page's gadgets while the query is blank, then
 * the search results without those page gadgets, and every listed ref by
 * its option value.
 */
function _buildListing(
  options: Readonly<{
    hasQuery: boolean;
    pageRefs: readonly Gadget.Ref[];
    results: readonly GadgetSearchResult[];
  }>,
): PickerListing {
  const pageRefs = options.hasQuery ? [] : options.pageRefs;
  const pageKeys = new Set(pageRefs.map(ChatMentionToken.buildRefKey));
  const results = options.results.filter((result) => {
    return !pageKeys.has(ChatMentionToken.buildRefKey(result.ref));
  });
  const listedRefs = [
    ...pageRefs,
    ...results.map(prop("ref")),
  ];
  const refsByKey = new Map(
    listedRefs.map((ref) => {
      return [ChatMentionToken.buildRefKey(ref), ref] as const;
    }),
  );
  return { pageRefs, results, refsByKey };
}

/**
 * Which listed page items turned out to be ones the user cannot open, as
 * each item reports once its summary loads, so the picker can hide the
 * page group when none is left.
 */
function useLockedPageRefs(
  pageRefs: readonly Gadget.Ref[],
): Pick<PickerState, "hasOpenablePageRefs" | "setPageRefLocked"> {
  const [lockedKeys, setLockedKeys] = useState<ReadonlySet<string>>(() => {
    return new Set();
  });
  const setPageRefLocked = useCallback((key: string, isLocked: boolean) => {
    setLockedKeys((current) => {
      if (current.has(key) === isLocked) {
        return current;
      }
      const updated = new Set(current);
      if (isLocked) {
        updated.add(key);
      } else {
        updated.delete(key);
      }
      return updated;
    });
  }, []);
  const hasOpenablePageRefs = pageRefs.some((ref) => {
    return !lockedKeys.has(ChatMentionToken.buildRefKey(ref));
  });
  return { hasOpenablePageRefs, setPageRefLocked };
}

/**
 * The picker's combobox, query, and what it lists. Closing it clears the
 * query, and the search runs only while it is open.
 */
export function useChatContextPickerState(): PickerState {
  const [query, setQuery] = useState("");
  const listId = useId();
  const combobox = useCombobox({
    onDropdownOpen: () => {
      combobox.focusSearchInput();
    },
    onDropdownClose: () => {
      combobox.resetSelectedOption();
      setQuery("");
    },
  });
  const pageRefs = useChatContextPageRefs();
  const search = useChatContextSearch(query, {
    isEnabled: combobox.dropdownOpened,
  });
  const hasQuery = query.trim() !== "";
  const listing = _buildListing({
    hasQuery,
    pageRefs,
    results: search.results,
  });
  useEffect(
    function keepHighlightInRange() {
      combobox.updateSelectedOptionIndex();
    },
    [combobox, search.results, hasQuery],
  );
  const lockedPageRefs = useLockedPageRefs(listing.pageRefs);
  return {
    combobox,
    listId,
    query,
    setQuery,
    hasQuery,
    listing,
    search,
    ...lockedPageRefs,
  };
}
