import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { BlockActions } from "@/views/DataPageView/editor/BlockActions/BlockActions";
import {
  getBlockActionContext,
  isBlockMenuTransaction,
  runBlockAction,
} from "@/views/DataPageView/editor/BlockActions/runBlockAction";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { isBox } from "@/views/DataPageView/layout/BlockMoves/fitBlock";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

/** Before the browser's own text shortcuts, which the editor falls back to. */
const PRIORITY = 900;

/** Whether a key asks for the menu of the thing that is selected. */
function _isMenuKey(options: {
  view: EditorView;
  event: KeyboardEvent;
}): boolean {
  const { view, event } = options;
  const { key, shiftKey, altKey, ctrlKey, metaKey } = event;
  // Where "/" needs Shift, these keys together are the numbered list.
  const isModSlash =
    key === "/" && (ctrlKey || metaKey) && !shiftKey && !altKey;
  // In text both of these open the browser's menu, with its spelling fixes.
  return (
    isModSlash ||
    (view.state.selection instanceof NodeSelection &&
      (key === "ContextMenu" || (key === "F10" && shiftKey)))
  );
}

function _getOutermostSingleBox(options: {
  doc: ProseMirrorNode;
  position: number;
}): number | undefined {
  const { doc, position } = options;
  const $position = doc.resolve(position);
  if (!isBox($position.parent) || $position.parent.childCount !== 1) {
    return undefined;
  }
  const box = $position.before();
  return _getOutermostSingleBox({ doc, position: box }) ?? box;
}

/** Opens the menu of the selected block, or the one around the caret. */
function _openMenu(options: {
  view: EditorView;
  interactions: PageInteractions;
}): boolean {
  const { view, interactions } = options;
  const original = getBlockActionContext(view.state)?.position;
  const mapping = AddLine.close({ view });
  if (original === undefined) {
    return false;
  }
  const mapped = mapping?.mapResult(original);
  if (mapped?.deleted) {
    return false;
  }
  const position = mapped?.pos ?? original;
  if (!view.state.doc.nodeAt(position)) {
    return false;
  }
  selectDataPageBlock(view, position);
  interactions.openMenu();
  return true;
}

function _createArrangePlugin(interactions: PageInteractions): Plugin<boolean> {
  const pluginKey = new PluginKey<boolean>("arrangeKeys");
  return new Plugin({
    key: pluginKey,
    state: {
      init: () => {
        return false;
      },
      apply: (tr) => {
        const original = tr.getMeta("appendedTransaction") ?? tr;
        return (
          (tr.docChanged || tr.selectionSet) &&
          !isBlockMenuTransaction(original) &&
          !AddLine.isTemporaryTransaction(original)
        );
      },
    },
    view: () => {
      return {
        update: (view, previous) => {
          if (
            view.state !== previous &&
            pluginKey.getState(view.state) &&
            interactions.getSnapshot().isMenuOpen
          ) {
            interactions.closeMenu();
          }
        },
      };
    },
    props: {
      handleKeyDown: (view, event) => {
        if (event.key === "Escape" && interactions.getSnapshot().isMenuOpen) {
          interactions.closeMenu();
          return true;
        }
        return _isMenuKey({ view, event }) && _openMenu({ view, interactions });
      },
    },
  });
}

/**
 * Arranges blocks from the keyboard. Alt and Shift with an arrow move the
 * block up or down, and the menu keys open the block menu for the rest.
 */
export function createArrangeKeys(
  options: Readonly<{ interactions: PageInteractions }>,
): Extension {
  const { interactions } = options;
  return Extension.create({
    name: "arrangeKeys",
    priority: PRIORITY,
    addKeyboardShortcuts() {
      const { view } = this.editor;
      const run = (id: string) => {
        return () => {
          const action = BlockActions.all.find((candidate) => {
            return candidate.id === id;
          })!;
          runBlockAction({
            view,
            interactions,
            action,
            getTargetPosition: ({ state, position }) => {
              return state.selection instanceof NodeSelection
                ? position
                : (_getOutermostSingleBox({ doc: state.doc, position }) ??
                    position);
            },
          });
          // At the end of the page the keys must not select text instead.
          return true;
        };
      };
      return {
        "Alt-Shift-ArrowUp": run("moveUp"),
        "Alt-Shift-ArrowDown": run("moveDown"),
      };
    },
    addProseMirrorPlugins: () => {
      return [_createArrangePlugin(interactions)];
    },
  });
}
