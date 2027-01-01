import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const ITEM = "[data-page-canvas-item]";

/** Marks the item that the editor's styles show in front of the others. */
const FRONT = "data-caret-front";

/** The drawn item of a canvas area that holds the caret. */
function _getCaretItem(view: EditorView): Element | undefined {
  const { selection } = view.state;
  return selection instanceof TextSelection
    ? (view.domAtPos(selection.head).node.parentElement?.closest(ITEM) ??
        undefined)
    : undefined;
}

/** Whether another item is what can be seen where the caret is. */
function _isCovered({
  view,
  item,
}: {
  view: EditorView;
  item: Element;
}): boolean {
  const { left, top, bottom } = view.coordsAtPos(view.state.selection.head);
  const seen = view.root.elementFromPoint(left, (top + bottom) / 2);
  const over = seen?.closest(ITEM);
  return !!over && over !== item;
}

/**
 * Shows an item of a canvas area in front of the others while the caret is in
 * it, once the caret was at a spot that another item covered, so that what is
 * written can be seen. Only what is drawn changes, never the stored order.
 * `createCanvasKeys` installs it.
 */
export function createCaretFrontPlugin(): Plugin {
  let caretItem: Element | undefined;
  return new Plugin({
    key: new PluginKey("caretFront"),
    view: () => {
      return {
        update: (view) => {
          const item = _getCaretItem(view);
          if (item !== caretItem) {
            caretItem?.removeAttribute(FRONT);
            caretItem = item;
          }
          // A selection that is dragged under a small item must not bring the
          // large one it started in over that small one.
          if (
            item &&
            view.state.selection.empty &&
            _isCovered({ view, item })
          ) {
            item.setAttribute(FRONT, "");
          }
        },
      };
    },
  });
}
