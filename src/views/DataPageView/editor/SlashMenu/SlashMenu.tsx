import { Combobox, useCombobox } from "@mantine/core";
import { forwardRef, useId, useImperativeHandle, useState } from "react";
import { useEditingAreaComboboxAria } from "@/components/RichText/MentionMenu/MentionMenuList/useEditingAreaComboboxAria";
import css from "@/views/DataPageView/editor/SlashMenu/SlashMenu.module.css";
import { SlashMenuOptions } from "@/views/DataPageView/editor/SlashMenu/SlashMenuOptions";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type { ComboboxProps } from "@mantine/core";

const MENU_VIEWPORT_PADDING_PX = 8;

/** Eight rows and the names of two groups. */
const MENU_MAX_HEIGHT_PX = 360;

const MENU_MIDDLEWARES: ComboboxProps["middlewares"] = {
  flip: true,
  shift: true,
  size: {
    padding: MENU_VIEWPORT_PADDING_PX,
    apply: ({ availableHeight, elements }) => {
      const height = Math.min(availableHeight, MENU_MAX_HEIGHT_PX);
      elements.floating.style.maxHeight = `${Math.max(height, 120)}px`;
    },
  },
};

/** Lets the suggestion plugin forward the editor's key presses. */
export type SlashMenuHandle = { onKeyDown: (event: KeyboardEvent) => boolean };

/** The props `createSlashMenuExtension` renders the menu with. */
export type SlashMenuProps = {
  items: readonly InsertItem[];

  /** What was typed after the `/`. */
  query: string;

  /** Where the typed `/` is on screen. */
  clientRect: (() => DOMRect | null) | null | undefined;
  onChoose: (item: InsertItem) => void;

  /** The page's editing area, which keeps focus while the menu is open. */
  editingArea: HTMLElement;
};

/** Which item is highlighted, and the ways to move to and choose one. */
function useSlashMenuChoice(props: SlashMenuProps) {
  const { items, onChoose } = props;
  const [highlight, setHighlight] = useState({ items, index: 0 });
  // A new query starts from the first match again.
  const index = highlight.items === items ? highlight.index : 0;
  const onKeyDown = (event: KeyboardEvent): boolean => {
    // These keys choose characters while an input method is composing.
    if (event.isComposing) {
      return false;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      const count = Math.max(1, items.length);
      setHighlight({ items, index: (index + step + count) % count });
      return true;
    }
    const item = items[index];
    if ((event.key === "Enter" || event.key === "Tab") && item) {
      onChoose(item);
      return true;
    }
    return false;
  };
  const onChooseId = (id: string) => {
    const item = items.find((candidate) => {
      return candidate.id === id;
    });
    if (item) {
      onChoose(item);
    }
  };
  return { highlightedItem: items[index], onKeyDown, onChooseId };
}

/**
 * The menu that opens when someone types `/` on a page: everything they can
 * add, narrowed by what they type next. The page keeps focus, so key presses
 * arrive through `onKeyDown` from the suggestion plugin.
 */
export const SlashMenu = forwardRef<SlashMenuHandle, SlashMenuProps>(
  function SlashMenu(props, ref) {
    const { items, query, clientRect, editingArea } = props;
    const listId = useId();
    const combobox = useCombobox({ opened: true });
    const { highlightedItem, onKeyDown, onChooseId } =
      useSlashMenuChoice(props);
    useImperativeHandle(ref, () => {
      return { onKeyDown };
    });
    useEditingAreaComboboxAria(
      editingArea,
      listId,
      highlightedItem ? `${listId}-${highlightedItem.id}` : undefined,
    );
    const rect = clientRect?.();
    return (
      <div
        className={css.anchor}
        style={{ left: rect?.left, top: rect?.top, blockSize: rect?.height }}
      >
        <Combobox
          store={combobox}
          position="bottom-start"
          width={300}
          withinPortal
          keepMounted={false}
          hideDetached={false}
          middlewares={MENU_MIDDLEWARES}
          onOptionSubmit={onChooseId}
        >
          <Combobox.Target>
            <div className={css.target} />
          </Combobox.Target>
          <Combobox.Dropdown className={css.dropdown} data-slash-menu="">
            <SlashMenuOptions
              listId={listId}
              items={items}
              query={query}
              highlightedId={highlightedItem?.id}
            />
          </Combobox.Dropdown>
        </Combobox>
      </div>
    );
  },
);
