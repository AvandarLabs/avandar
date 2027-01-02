import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useEditingAreaComboboxAria } from "@/components/RichText/MentionMenu/MentionMenuList/useEditingAreaComboboxAria";
import type {
  MentionMenuGroup,
  MentionMenuItem,
} from "@/components/RichText/MentionMenu/buildMentionMenuGroups/buildMentionMenuGroups";
import type {
  MentionMenuListHandle,
  MentionMenuListProps,
  MentionMenuSelection,
} from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuList";
import type { Ref } from "react";

type KeyDownContext = {
  items: readonly MentionMenuItem[];
  highlightedId: string | undefined;
  highlightId: (itemId: string) => void;
  command: (selection: MentionMenuSelection) => void;
};

type NavigationOptions = Pick<
  MentionMenuListProps,
  "groups" | "searchFailed" | "command" | "editingArea"
> & { listboxId: string };

type MentionMenuNavigation = {
  /** The groups to draw: only people while a search status shows. */
  visibleGroups: MentionMenuGroup[];
  highlightedItem: MentionMenuItem | undefined;
  buildOptionId: (itemId: string) => string;

  /** Inserts the row the author clicked, as a link when it is a gadget. */
  chooseItemById: (itemId: string) => void;
};

/**
 * The index of the highlighted row: the row with `highlightedId`, or the
 * first row when nothing is highlighted yet or that row went away.
 */
function _getHighlightedIndex({
  items,
  highlightedId,
}: {
  items: readonly MentionMenuItem[];
  highlightedId: string | undefined;
}): number {
  const index = items.findIndex((item) => {
    return item.id === highlightedId;
  });
  return index === -1 ? 0 : index;
}

/**
 * Scrolls `list` just far enough to bring `row` inside it, and does nothing
 * when the row is already in view. It moves only the list, where
 * `scrollIntoView` would also scroll the page behind the menu.
 */
function _scrollListToRow({
  list,
  row,
}: {
  list: HTMLElement;
  row: HTMLElement;
}): void {
  const listBounds = list.getBoundingClientRect();
  const rowBounds = row.getBoundingClientRect();
  if (rowBounds.top < listBounds.top) {
    list.scrollTop += rowBounds.top - listBounds.top;
  } else if (rowBounds.bottom > listBounds.bottom) {
    list.scrollTop += rowBounds.bottom - listBounds.bottom;
  }
}

function _buildSelection({
  item,
  display,
}: {
  item: MentionMenuItem;
  display: "link" | "embed";
}): MentionMenuSelection {
  return item.kind === "person"
    ? { kind: "person", candidate: item.candidate }
    : { kind: "gadget", display, result: item.result };
}

/**
 * The selection a key press makes on the highlighted row, or undefined when
 * the key is not a choice. Ctrl, Meta, and Alt always fall through, so
 * Mod-Enter still submits. Shift+Enter embeds a gadget and falls through on
 * a member, where it makes a line break.
 */
function _getSelectionFromKey({
  event,
  item,
}: {
  event: KeyboardEvent;
  item: MentionMenuItem;
}): MentionMenuSelection | undefined {
  if (event.key !== "Enter" && event.key !== "Tab") {
    return undefined;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return undefined;
  }
  if (!event.shiftKey) {
    return _buildSelection({ item, display: "link" });
  }
  return event.key === "Enter" && item.kind === "gadget"
    ? _buildSelection({ item, display: "embed" })
    : undefined;
}

/**
 * Moves the highlight on arrow keys and chooses the highlighted row on
 * Enter, Shift+Enter, or Tab. Returns whether the editor must ignore the key.
 */
function _onListKeyDown({
  event,
  context,
}: {
  event: KeyboardEvent;
  context: KeyDownContext;
}): boolean {
  const { items } = context;
  const isArrowKey = event.key === "ArrowDown" || event.key === "ArrowUp";
  const currentIndex = _getHighlightedIndex({
    items,
    highlightedId: context.highlightedId,
  });
  const currentItem = items[currentIndex];
  if (!currentItem) {
    // Nothing to move through, but the caret must not move either.
    return isArrowKey;
  }
  if (isArrowKey) {
    const step = event.key === "ArrowDown" ? 1 : -1;
    const nextItem = items[(items.length + currentIndex + step) % items.length];
    if (nextItem) {
      context.highlightId(nextItem.id);
    }
    return true;
  }
  const selection = _getSelectionFromKey({ event, item: currentItem });
  if (selection) {
    context.command(selection);
  }
  return selection !== undefined;
}

/**
 * Keeps the highlight as a row id in React state rather than in the
 * Combobox store's DOM-based selection, which misses options the portal has
 * not rendered yet. Keying it by id keeps the author's row highlighted when
 * gadget results arrive above it. Until the author moves the highlight, the
 * first row is pinned the same way, so people who show up first stay
 * highlighted when gadget groups later arrive before them. When the pinned
 * row goes away, the first row is pinned instead. The ref mirrors the
 * highlight so key presses arriving before a re-render still see the latest
 * row.
 */
function useHighlightedItem(items: readonly MentionMenuItem[]) {
  const [highlightedId, setHighlightedId] = useState<string>();
  const highlightedIdRef = useRef<string | undefined>(undefined);
  const highlightId = useCallback((itemId: string) => {
    highlightedIdRef.current = itemId;
    setHighlightedId(itemId);
  }, []);
  const firstItemId = items[0]?.id;
  const isHighlightedIdShown = items.some((item) => {
    return item.id === highlightedId;
  });
  useEffect(
    function highlightFirstVisibleItem() {
      if (firstItemId !== undefined && !isHighlightedIdShown) {
        highlightId(firstItemId);
      }
    },
    [firstItemId, isHighlightedIdShown, highlightId],
  );
  const highlightedItem = items[_getHighlightedIndex({ items, highlightedId })];
  return { highlightedItem, highlightedIdRef, highlightId };
}

function useVisibleGroups(
  options: Pick<NavigationOptions, "groups" | "searchFailed">,
) {
  const { groups, searchFailed } = options;
  const visibleGroups = useMemo(() => {
    // A search in flight keeps the last gadgets on screen. Only a failed
    // search hides them, behind its retry message.
    return groups.filter((group) => {
      return group.key === "people" || !searchFailed;
    });
  }, [groups, searchFailed]);
  const items = useMemo(() => {
    return visibleGroups.flatMap((group) => {
      return group.items;
    });
  }, [visibleGroups]);
  return { visibleGroups, items };
}

function useScrollHighlightedRow({
  listboxId,
  highlightedOptionId,
  items,
}: {
  listboxId: string;
  highlightedOptionId: string | undefined;
  items: readonly MentionMenuItem[];
}): void {
  // The editor keeps focus, so the browser never scrolls to the highlight.
  // Rerun on `items` too: groups arriving above the pinned row push it out
  // of view without the highlight itself changing.
  useEffect(
    function scrollHighlightedItem() {
      const list = document.getElementById(listboxId);
      const row =
        highlightedOptionId === undefined
          ? null
          : document.getElementById(highlightedOptionId);
      if (list && row) {
        _scrollListToRow({ list, row });
      }
    },
    [listboxId, highlightedOptionId, items],
  );
}

/**
 * The highlight and keyboard handling behind `MentionMenuList`: one flat
 * highlight across every visible group, the key handler the suggestion
 * plugin calls through `ref`, and the editing area's combobox attributes.
 * It also keeps the highlighted row scrolled into view.
 */
export function useMentionMenuNavigation(
  ref: Ref<MentionMenuListHandle>,
  options: NavigationOptions,
): MentionMenuNavigation {
  const { command, editingArea, listboxId } = options;
  const { visibleGroups, items } = useVisibleGroups(options);
  const { highlightedItem, highlightedIdRef, highlightId } =
    useHighlightedItem(items);
  const buildOptionId = (itemId: string): string => {
    return `${listboxId}-${itemId}`;
  };
  const highlightedOptionId = highlightedItem
    ? buildOptionId(highlightedItem.id)
    : undefined;
  useScrollHighlightedRow({ listboxId, highlightedOptionId, items });
  useEditingAreaComboboxAria(editingArea, listboxId, highlightedOptionId);
  useImperativeHandle(ref, () => {
    return {
      onKeyDown: (event) => {
        return _onListKeyDown({
          event,
          context: {
            items,
            highlightedId: highlightedIdRef.current,
            highlightId,
            command,
          },
        });
      },
    };
  }, [command, items, highlightId, highlightedIdRef]);
  const chooseItemById = (itemId: string): void => {
    const chosenItem = items.find((item) => {
      return item.id === itemId;
    });
    if (chosenItem) {
      command(_buildSelection({ item: chosenItem, display: "link" }));
    }
  };
  return { visibleGroups, highlightedItem, buildOptionId, chooseItemById };
}
