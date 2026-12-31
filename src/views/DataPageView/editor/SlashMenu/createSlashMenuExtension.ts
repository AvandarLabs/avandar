import { i18n } from "@lingui/core";
import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ReactRenderer } from "@tiptap/react";
import { exitSuggestion, Suggestion } from "@tiptap/suggestion";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { SlashMenu } from "@/views/DataPageView/editor/SlashMenu/SlashMenu";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type {
  SlashMenuHandle,
  SlashMenuProps,
} from "@/views/DataPageView/editor/SlashMenu/SlashMenu";
import type { Editor, Range } from "@tiptap/core";
import type { SuggestionProps } from "@tiptap/suggestion";

function _findItems(query: string): InsertItem[] {
  return InsertItems.find({
    query,
    translate: (message) => {
      return i18n._(message);
    },
  });
}

/**
 * Whether what was typed after `/` looks something up. It does not after a
 * space, as in "and / or", or with several words that nothing is called.
 */
function _isSearch(query: string): boolean {
  const hasGoneOn = /\s.*\s/.test(query);
  return !/^\s/.test(query) && (!hasGoneOn || _findItems(query).length > 0);
}

/** Swaps the typed `/query` for the chosen item, as an undo step of its own. */
function _chooseItem(options: {
  editor: Editor;
  range: Range;
  item: InsertItem;
}): void {
  const { editor, range, item } = options;
  const { view } = editor;
  const cleanPosition = AddLine.prepareForChoice({ view, range });
  const tr = view.state.tr;
  if (cleanPosition === undefined) {
    tr.delete(range.from, range.to);
  }
  const position = cleanPosition ?? getDataPageBlockPosition(tr.selection);
  if (position !== undefined) {
    const block = item.makeBlock();
    const inserted = insertDataPageBlock(tr, { block, position });
    if (inserted !== undefined && block.type === "image") {
      editor.storage.pictureFiles?.pendingAdditions.add(block.id);
      setBlockAttributes(tr, {
        position: inserted,
        attributes: { pictureUploadToken: { id: block.id } },
      });
    }
  }
  view.dispatch(closeHistory(tr).scrollIntoView());
  view.focus();
}

type SlashMenuPluginState = {
  active: boolean;
  range: Range;
  decorationId?: string;
};

function _isCurrentSuggestion(options: {
  pluginKey: PluginKey<SlashMenuPluginState>;
  props: SuggestionProps<InsertItem, InsertItem>;
}): boolean {
  const { pluginKey, props } = options;
  if (props.editor.isDestroyed) {
    return false;
  }
  const current = pluginKey.getState(props.editor.state);
  const markedId = props.decorationNode?.getAttribute("data-decoration-id");
  return (
    !!current?.active &&
    current.range.from === props.range.from &&
    current.range.to === props.range.to &&
    (markedId === undefined ||
      markedId === null ||
      markedId === current.decorationId)
  );
}

function _buildSlashMenuProps(
  props: SuggestionProps<InsertItem, InsertItem>,
): SlashMenuProps {
  return {
    items: props.items,
    query: props.query,
    clientRect: props.clientRect,
    onChoose: props.command,
    editingArea: props.editor.view.dom,
  };
}

function _createMenuRenderer(pluginKey: PluginKey<SlashMenuPluginState>) {
  let renderer: ReactRenderer<SlashMenuHandle, SlashMenuProps> | undefined;
  return {
    onStart: (props: SuggestionProps<InsertItem, InsertItem>) => {
      if (!_isCurrentSuggestion({ pluginKey, props })) {
        return;
      }
      renderer?.element.remove();
      renderer?.destroy();
      renderer = new ReactRenderer(SlashMenu, {
        props: _buildSlashMenuProps(props),
        editor: props.editor,
      });
      document.body.appendChild(renderer.element);
    },
    onUpdate: (props: SuggestionProps<InsertItem, InsertItem>) => {
      if (_isCurrentSuggestion({ pluginKey, props })) {
        renderer?.updateProps(_buildSlashMenuProps(props));
      }
    },
    // The suggestion plugin closes the menu on Escape itself.
    onKeyDown: ({ event }: { event: KeyboardEvent }) => {
      return renderer?.ref?.onKeyDown(event) ?? false;
    },
    onExit: ({ editor }: SuggestionProps<InsertItem, InsertItem>) => {
      if (!editor.isDestroyed) {
        const current = pluginKey.getState(editor.state);
        AddLine.close({
          view: editor.view,
          exceptRange: current?.active ? current.range : undefined,
        });
      }
      renderer?.element.remove();
      renderer?.destroy();
      renderer = undefined;
    },
  };
}

function _createSlashSearchDecorationPlugin(
  pluginKey: PluginKey<{ active: boolean; range: Range }>,
): Plugin {
  return new Plugin({
    props: {
      handleDOMEvents: {
        blur(view, event) {
          if (
            pluginKey.getState(view.state)?.active &&
            !(
              event.relatedTarget instanceof Element &&
              event.relatedTarget.closest("[data-slash-menu]") !== null
            )
          ) {
            exitSuggestion(view, pluginKey);
          }
          return false;
        },
      },
      decorations(state) {
        const search = pluginKey.getState(state);
        if (!search?.active) {
          return null;
        }
        const { from, to } = search.range;
        const start = state.doc.resolve(from);
        if (
          !start.parent.isTextblock ||
          from !== start.start() ||
          to !== start.end()
        ) {
          return null;
        }
        return DecorationSet.create(state.doc, [
          Decoration.node(start.before(), start.after(), {
            "data-slash-search-line": "",
          }),
        ]);
      },
    },
  });
}

/**
 * Opens a menu of everything a page can hold when someone types `/` at the
 * start of a line or after a space.
 */
export function createSlashMenuExtension(): Extension {
  const pluginKey = new PluginKey<SlashMenuPluginState>("slashMenu");
  return Extension.create({
    name: "slashMenu",
    priority: 1000,
    addKeyboardShortcuts() {
      return {
        "Mod-z": () => {
          if (!AddLine.cancel(this.editor.view)) {
            return false;
          }
          exitSuggestion(this.editor.view, pluginKey);
          return true;
        },
      };
    },
    addProseMirrorPlugins() {
      return [
        AddLine.createPlugin({ pluginKey, isSearch: _isSearch }),
        Suggestion<InsertItem, InsertItem>({
          editor: this.editor,
          pluginKey,
          char: "/",
          // Names such as "Large heading" have a space in them.
          allowSpaces: true,
          allow: ({ state, range }) => {
            const { parent } = state.doc.resolve(range.from);
            const query = state.doc.textBetween(range.from + 1, range.to);
            return !parent.type.spec.code && _isSearch(query);
          },
          items: ({ query }) => {
            return _findItems(query);
          },
          command: ({ editor, range, props }) => {
            _chooseItem({ editor, range, item: props });
          },
          render: () => {
            return _createMenuRenderer(pluginKey);
          },
        }),
        _createSlashSearchDecorationPlugin(pluginKey),
      ];
    },
  });
}
