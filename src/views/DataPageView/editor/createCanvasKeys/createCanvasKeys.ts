import { isNonNullish } from "@avandar/utils";
import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { BlockActionRunner } from "@/views/DataPageView/editor/BlockActions/BlockActionRunner";
import { blockPlacementAnnouncement } from "@/views/DataPageView/editor/copy/blockPlacementAnnouncement";
import { createCaretFrontPlugin } from "@/views/DataPageView/editor/createCaretFrontPlugin/createCaretFrontPlugin";
import { measureCanvasSurface } from "@/views/DataPageView/editor/interactions/measureCanvasSurface";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles/LayoutStyles";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { CanvasGeometry } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { CanvasNudgeKey } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import type { Editor } from "@tiptap/core";
import type { ResolvedPos } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Before `BlockGuards`, whose Enter starts a line below a selected block. */
const PRIORITY = 1010;

/** What an arrow key moves something by, and what it does with Shift. */
const NUDGE_PX = 8;
const LARGE_NUDGE_PX = 40;

/** The arrow keys that come to a canvas area from the lines around it. */
const VERTICAL_KEYS: Partial<Record<CanvasNudgeKey, "up" | "down">> = {
  ArrowUp: "up",
  ArrowDown: "down",
};

/** What a list is made of. */
const LIST_NODE_NAMES = ["bulletList", "orderedList", "listItem"];

type CanvasKeysOptions = {
  interactions: PageInteractions;

  /** Moves focus into a gadget. False when nothing in it takes focus. */
  onEnterGadget: (blockId: string) => boolean;
};

/** Where the selected canvas item starts, or undefined. */
function _getItemPosition({ selection }: EditorState): number | undefined {
  return selection instanceof NodeSelection &&
    CanvasItems.isItem(selection.node)
    ? selection.from
    : undefined;
}

/** Whether a whole canvas area is selected. */
function _isAreaSelected({ selection }: EditorState): boolean {
  return (
    selection instanceof NodeSelection &&
    selection.node.type.name === "canvasArea"
  );
}

function _nudge(options: {
  view: EditorView;
  interactions: PageInteractions;
  key: CanvasNudgeKey;
  stepPx: number;
}): boolean {
  const { view, interactions, key, stepPx } = options;
  const position = _getItemPosition(view.state);
  const surface =
    position === undefined
      ? undefined
      : measureCanvasSurface({ view, position });
  if (position === undefined || !surface) {
    return false;
  }
  const item = view.state.doc.nodeAt(position)!;
  const attributes = CanvasGeometry.getNudgedBox({
    box: CanvasItems.getBox(item),
    key,
    stepPx,
    surface,
    direction: PageMeasure.getPageDirection(view),
  });
  LayoutStyles.commit(view, {
    changes: [{ position, attributes }],
    burst: `nudge-${item.attrs.id}`,
  });
  const moved = BlockActionRunner.getContext(view.state)!;
  interactions.announce(blockPlacementAnnouncement(moved));
  return true;
}

/** Goes to the buttons that add something to an area. */
function _focusBar(options: { view: EditorView; position: number }): boolean {
  const area = PageMeasure.getNodeElement(options);
  const button = area?.querySelector<HTMLElement>("[data-canvas-bar] button");
  button?.focus();
  return isNonNullish(button);
}

/** Goes from an area to its items, from each to the next, and to its bar. */
function _selectNext(view: EditorView): boolean {
  const { state } = view;
  const { selection } = state;
  if (_isAreaSelected(state)) {
    const position = selection.from;
    if (state.doc.nodeAt(position)!.childCount === 0) {
      return _focusBar({ view, position });
    }
    selectDataPageBlock(view, position + 1);
    return true;
  }
  const place = CanvasItems.getPlace({
    doc: state.doc,
    position: selection.from,
  });
  if (_getItemPosition(state) === undefined || !place) {
    return false;
  }
  if (place.index === place.area.childCount - 1) {
    return _focusBar({ view, position: place.areaPosition });
  }
  selectDataPageBlock(view, selection.to);
  return true;
}

/** Goes from each item to the one before it, and from the first to its area. */
function _selectPrevious(view: EditorView): boolean {
  const { state } = view;
  const { from } = state.selection;
  const place = CanvasItems.getPlace({ doc: state.doc, position: from });
  if (_getItemPosition(state) === undefined || !place) {
    return false;
  }
  const { area, areaPosition, index } = place;
  const previousSize = area.maybeChild(index - 1)?.nodeSize;
  selectDataPageBlock(
    view,
    previousSize === undefined ? areaPosition : from - previousSize,
  );
  return true;
}

/** Goes into the gadget that is all an item holds. Text needs no help. */
function _enterItem(
  options: Readonly<
    Pick<CanvasKeysOptions, "onEnterGadget"> & { state: EditorState }
  >,
): boolean {
  const { state, onEnterGadget } = options;
  const position = _getItemPosition(state);
  const content =
    position === undefined ? undefined : state.doc.nodeAt(position)!.firstChild;
  if (content?.type.name !== "gadget") {
    return false;
  }
  onEnterGadget(content.attrs.id);
  return true;
}

/**
 * Where the caret's line ends, going down or up. The last or first line of a
 * list ends where the list does.
 */
function _getLineEdge(options: {
  $side: ResolvedPos;
  isDown: boolean;
}): ResolvedPos {
  const { $side, isDown } = options;
  let { depth } = $side;
  while (depth > 1) {
    const parent = $side.node(depth - 1);
    const outermostIndex = isDown ? parent.childCount - 1 : 0;
    const isOutermost = $side.index(depth - 1) === outermostIndex;
    if (!isOutermost || !LIST_NODE_NAMES.includes(parent.type.name)) {
      break;
    }
    depth -= 1;
  }
  return $side.doc.resolve(isDown ? $side.after(depth) : $side.before(depth));
}

/** Selects an area as a whole when the caret comes to it from outside. */
function _selectArea(options: {
  view: EditorView;
  direction: "up" | "down";
}): boolean {
  const { view, direction } = options;
  const { selection } = view.state;
  const { $from, $to } = selection;
  const isDown = direction === "down";
  // a selected block and the gap between two blocks have no lines of their own
  const isInText =
    !(selection instanceof NodeSelection) && $from.parent.inlineContent;
  if (
    isInText &&
    ($from.parent !== $to.parent || !view.endOfTextblock(direction))
  ) {
    return false;
  }
  const $side = isDown ? $to : $from;
  const $edge = isInText ? _getLineEdge({ $side, isDown }) : $side;
  const area = isDown ? $edge.nodeAfter : $edge.nodeBefore;
  if (area?.type.name !== "canvasArea") {
    return false;
  }
  selectDataPageBlock(view, isDown ? $edge.pos : $edge.pos - area.nodeSize);
  return true;
}

/** What is alone in an item is selected as the item. */
function _selectWholeItem(state: EditorState): Transaction | null {
  const { selection } = state;
  const { parent } = selection.$from;
  return selection instanceof NodeSelection &&
    CanvasItems.isItem(parent) &&
    parent.childCount === 1
    ? state.tr.setSelection(
        NodeSelection.create(state.doc, selection.$from.before()),
      )
    : null;
}

/** The arrow keys, which move the selected item or come to an area. */
function _makeArrowKeys(
  options: Readonly<
    Pick<CanvasKeysOptions, "interactions"> & { editor: Editor }
  >,
): Record<string, () => boolean> {
  const { editor, interactions } = options;
  const nudge = (step: { key: CanvasNudgeKey; stepPx: number }) => {
    return _nudge({ view: editor.view, interactions, ...step });
  };
  const keys = (
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const
  ).map((key) => {
    const direction = VERTICAL_KEYS[key];
    return {
      [key]: () => {
        return (
          nudge({ key, stepPx: NUDGE_PX }) ||
          (direction !== undefined &&
            _selectArea({ view: editor.view, direction }))
        );
      },
      [`Shift-${key}`]: () => {
        return nudge({ key, stepPx: LARGE_NUDGE_PX });
      },
    };
  });
  return Object.assign({}, ...keys);
}

/**
 * Works a canvas area from the keyboard. Up and Down select the area, Tab goes
 * through what is on it, arrows move the selected item, and Enter goes into
 * it. Escape, the block menu and Delete are the same as for other blocks.
 */
export function createCanvasKeys(
  options: Readonly<CanvasKeysOptions>,
): Extension {
  const { interactions, onEnterGadget } = options;
  return Extension.create({
    name: "canvasKeys",
    priority: PRIORITY,
    addKeyboardShortcuts() {
      const { editor } = this;
      return {
        ..._makeArrowKeys({ editor, interactions }),
        Tab: () => {
          return _selectNext(editor.view);
        },
        "Shift-Tab": () => {
          return _selectPrevious(editor.view);
        },
        Enter: () => {
          return _enterItem({ state: editor.state, onEnterGadget });
        },
      };
    },
    addProseMirrorPlugins: () => {
      return [
        createCaretFrontPlugin(),
        new Plugin({
          key: new PluginKey("canvasKeys"),
          appendTransaction: (_transactions, _previous, state) => {
            return _selectWholeItem(state);
          },
        }),
      ];
    },
  });
}
