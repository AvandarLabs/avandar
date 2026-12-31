import { Extension } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { PageStartPaste } from "@/views/DataPageView/editor/BlockGuards/PageStartPaste";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { Node as ProseMirrorNode, ResolvedPos } from "@tiptap/pm/model";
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

/** What items hold, to put on the page. */
function _toBlockSlice(items: readonly ProseMirrorNode[]): Slice {
  return new Slice(Fragment.from(items.flatMap(CanvasItems.getBlocks)), 0, 0);
}

/** Where the canvas item starts that a position is inside, or undefined. */
function _getItemAround($position: ResolvedPos): number | undefined {
  for (let { depth } = $position; depth > 0; depth -= 1) {
    if (CanvasItems.isItem($position.node(depth))) {
      return $position.before(depth);
    }
  }
  return undefined;
}

/**
 * Whether the selection has an end in a canvas item that does not hold the
 * other end. Dropping it would split the area, or make another one.
 */
function _runsAcrossItems({ selection }: EditorState): boolean {
  return _getItemAround(selection.$from) !== _getItemAround(selection.$to);
}

/**
 * What a slice would put down. A block around all of the dragged text, such as
 * the area or row that the text is in, stays behind.
 */
function _getCarried({ content, openStart, openEnd }: Slice): Fragment {
  const only = content.childCount === 1 ? content.firstChild! : undefined;
  return only?.childCount === 1 && openStart > 0 && openEnd > 0
    ? _getCarried(new Slice(only.content, openStart - 1, openEnd - 1))
    : content;
}

/** Whether a slice brings a block that no item of a canvas area can hold. */
function _holdsWideBlock(slice: Slice): boolean {
  let found = false;
  _getCarried(slice).descendants((node) => {
    if (["row", "canvasArea"].includes(node.type.name)) {
      found = true;
    }
  });
  return found;
}

/** Where the canvas area starts that a position is inside, or undefined. */
function _getAreaAround($position: ResolvedPos): number | undefined {
  // An area can be inside a box, so it is not always right below the page.
  for (let { depth } = $position; depth > 0; depth -= 1) {
    if ($position.node(depth).type.name === "canvasArea") {
      return $position.before(depth);
    }
  }
  return undefined;
}

/** Whether something let go of here would land in a canvas area. */
function _isDropInArea(options: {
  view: EditorView;
  event: DragEvent;
}): boolean {
  const { view, event } = options;
  const target = view.posAtCoords({ left: event.clientX, top: event.clientY });
  return (
    target !== null &&
    _getAreaAround(view.state.doc.resolve(target.pos)) !== undefined
  );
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
  return _getAreaAround($from);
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

/** Pastes items onto the area being worked in. False when there is none. */
function _handleItemPaste(options: {
  view: EditorView;
  event: ClipboardEvent;
  slice: Slice;
}): boolean {
  const { view, event, slice } = options;
  const items = _getItems(slice);
  if (items.length === 0) {
    return false;
  }
  // Pasting above the first block selects it, which is not working in it.
  if (PageStartPaste.isPageStartPaste(event)) {
    return PageStartPaste.insertSlice({ view, slice: _toBlockSlice(items) });
  }
  const areaPosition = _getAreaPosition(view.state);
  if (areaPosition === undefined) {
    return false;
  }
  _pasteItems({ view, areaPosition, items });
  return true;
}

/**
 * Pastes items of a canvas area. On an area they lie beside what they were
 * copied from. Anywhere else the page gets what they hold. An item is never
 * dropped as text is: it moves by its edge and grip. For the same reason,
 * selected text that runs across the edge of an item cannot be dragged. Text
 * that holds a whole row or area cannot be dropped into an area, which would
 * be split around it.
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
              : _toBlockSlice(items);
          },
          handlePaste: (view, event, slice) => {
            return _handleItemPaste({ view, event, slice });
          },
          handleDrop: (view, event, slice) => {
            // Outside an area, the editor would make a new one around an item.
            return (
              slice.content.content.some(CanvasItems.isItem) ||
              (_holdsWideBlock(slice) && _isDropInArea({ view, event }))
            );
          },
          handleDOMEvents: {
            dragstart: (view, event) => {
              const isRefused = _runsAcrossItems(view.state);
              if (isRefused) {
                event.preventDefault();
              }
              return isRefused;
            },
          },
        },
      }),
    ];
  },
});
