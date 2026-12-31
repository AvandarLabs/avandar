import { Extension } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Before `BlockGuards`, which pastes below a selected block. */
const PRIORITY = 1010;

/** What was copied, when it is nothing but items of canvas areas. */
function _getItems({ content }: Slice): readonly ProseMirrorNode[] {
  return content.childCount > 0 && content.content.every(CanvasItems.isItem)
    ? content.content
    : [];
}

/** Where the canvas area starts that is selected or being worked in. */
function _getAreaPosition({ selection }: EditorState): number | undefined {
  const { $from, from } = selection;
  if (
    selection instanceof NodeSelection &&
    selection.node.type.name === "canvasArea"
  ) {
    return from;
  }
  return $from.depth > 0 && $from.node(1).type.name === "canvasArea"
    ? $from.before(1)
    : undefined;
}

/** Adds copies of items to an area and selects the last one. */
function _pasteItems(options: {
  view: EditorView;
  areaPosition: number;
  items: readonly ProseMirrorNode[];
}): void {
  const { view, areaPosition, items } = options;
  const { tr } = view.state;
  items.forEach((item) => {
    const area = tr.doc.nodeAt(areaPosition)!;
    const position = areaPosition + area.nodeSize - 1;
    tr.insert(position, CanvasItems.makeCopy({ item, area }));
    tr.setSelection(NodeSelection.create(tr.doc, position));
  });
  view.dispatch(tr.scrollIntoView().setMeta("paste", true));
}

/**
 * Pastes items of a canvas area. On an area they lie beside what they were
 * copied from. Anywhere else the page gets what they hold.
 */
export const CanvasPaste = Extension.create({
  name: "canvasPaste",
  priority: PRIORITY,
  addProseMirrorPlugins: () => {
    return [
      new Plugin({
        key: new PluginKey("canvasPaste"),
        props: {
          transformPasted: (slice, view) => {
            const items = _getItems(slice);
            return items.length === 0 ||
              _getAreaPosition(view.state) !== undefined
              ? slice
              : new Slice(
                  Fragment.from(items.flatMap(CanvasItems.getBlocks)),
                  0,
                  0,
                );
          },
          handlePaste: (view, _event, slice) => {
            const items = _getItems(slice);
            const areaPosition = _getAreaPosition(view.state);
            if (items.length === 0 || areaPosition === undefined) {
              return false;
            }
            _pasteItems({ view, areaPosition, items });
            return true;
          },
        },
      }),
    ];
  },
});
