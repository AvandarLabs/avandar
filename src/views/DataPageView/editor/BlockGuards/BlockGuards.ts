import { t } from "@lingui/core/macro";
import { Extension, isMacOS, isiOS } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
} from "@tiptap/pm/state";
import { notifySuccess } from "@/utils/notifications/notify";
import {
  getSelectedBlock,
  hasKeptBlock,
  hasLockedBlock,
  isGuardedSelection,
} from "@/views/DataPageView/editor/BlockGuards/blockGuardHelpers";
import { joinAdjacentListItem } from "@/views/DataPageView/editor/joinAdjacentListItem/joinAdjacentListItem";
import { removeDataPageBlock } from "@/views/DataPageView/editor/removeDataPageBlock";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { isBox } from "@/views/DataPageView/layout/BlockMoves/fitBlock";
import type { Slice } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Runs before the shared editing shortcuts, which would delete blocks. */
const PRIORITY = 1000;

type Dispatch = (tr: Transaction) => void;

const pageStartPastes = new WeakSet<ClipboardEvent>();

/** Pastes into a new first block using the editor's clipboard parser and hooks. */
export function pasteAtPageStart(
  view: EditorView,
  event: ClipboardEvent,
): boolean {
  const clipboard = event.clipboardData;
  const html = clipboard?.getData("text/html");
  const text = clipboard?.getData("text/plain");
  if (!html && !text) {
    return false;
  }
  const { doc, selection, tr } = view.state;
  // Parse in the page's context, even if the last caret was in a list or code.
  view.dispatch(tr.setSelection(NodeSelection.create(doc, 0)));
  pageStartPastes.add(event);
  try {
    if (html) {
      view.pasteHTML(html, event);
    }
    if (text && view.state.doc === doc) {
      view.pasteText(text, event);
    }
  } finally {
    pageStartPastes.delete(event);
    if (view.state.doc === doc) {
      view.dispatch(view.state.tr.setSelection(selection));
    }
  }
  return view.state.doc !== doc;
}

/** Inserts the parsed clipboard contents before the first block in one step. */
function _pasteAtPageStart(view: EditorView, slice: Slice): boolean {
  if (slice.size === 0) {
    return true;
  }
  const tr = view.state.tr.replaceRange(0, 0, slice);
  if (tr.docChanged) {
    const end = tr.mapping.map(0, 1);
    tr.setSelection(Selection.near(tr.doc.resolve(end), -1));
    view.dispatch(
      closeHistory(tr)
        .setMeta("paste", true)
        .setMeta("uiEvent", "paste")
        .scrollIntoView(),
    );
  }
  return true;
}

/**
 * Where to add something below a selected block. A block that its column or
 * box cannot hold goes below the whole row or box.
 */
function _getPositionBelow(options: {
  selection: Selection;
  canStay: (index: number) => boolean;
}): number {
  const { $to, to } = options.selection;
  return $to.depth === 0 ||
    (options.selection instanceof NodeSelection && options.canStay($to.index()))
    ? to
    : $to.after(1);
}

function _pasteBelow(options: { view: EditorView; slice: Slice }): boolean {
  const { view, slice } = options;
  const { selection } = view.state;
  if (!isGuardedSelection(view.state)) {
    return false;
  }
  if (slice.size === 0) {
    return true;
  }
  const { parent } = selection.$to;
  const paragraph = view.state.schema.nodes.paragraph!;
  const position = _getPositionBelow({
    selection,
    canStay: (index) => {
      return slice.content.content.every(({ type }) => {
        return parent.canReplaceWith(
          index,
          index,
          type.isInline ? paragraph : type,
        );
      });
    },
  });
  // The pasted content takes the place of a blank line, so text cut from the
  // middle of a paragraph becomes a paragraph of its own.
  const tr = view.state.tr.insert(position, paragraph.create());
  tr.replaceRange(position + 1, position + 1, slice);
  view.dispatch(tr.scrollIntoView());
  return true;
}

function _startTextBelow(options: {
  state: EditorState;
  dispatch: Dispatch;
}): boolean {
  const { state, dispatch } = options;
  const selection = getSelectedBlock(state);
  if (!selection) {
    return false;
  }
  const { parent } = selection.$to;
  const paragraph = state.schema.nodes.paragraph!;
  const position = _getPositionBelow({
    selection,
    canStay: (index) => {
      return parent.canReplaceWith(index, index, paragraph);
    },
  });
  const tr = state.tr.insert(position, paragraph.create());
  dispatch(
    tr
      .setSelection(TextSelection.create(tr.doc, position + 1))
      .scrollIntoView(),
  );
  return true;
}

/**
 * Puts the caret at the end of a selected block that holds text. A row or a
 * box holds blocks instead, and Enter starts a line below it, which is the
 * way out of one at the end of a page.
 */
function _editText(options: {
  state: EditorState;
  dispatch: Dispatch;
}): boolean {
  const { state, dispatch } = options;
  const selected = getSelectedBlock(state);
  const isLayout =
    selected?.node.type.name === "row" || (selected && isBox(selected.node));
  if (!selected || selected.node.isAtom || isLayout) {
    return false;
  }
  const inside = Selection.findFrom(
    state.doc.resolve(selected.to - 1),
    -1,
    true,
  );
  if (!inside || inside.from < selected.from) {
    return false;
  }
  dispatch(state.tr.setSelection(inside));
  return true;
}

/**
 * Whether the caret is in a blank line that is all its column or box holds.
 * Deleting there takes the column or box away, instead of merging it into its
 * neighbor.
 */
function _isAloneAndBlank(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  return (
    empty &&
    $from.depth > 1 &&
    $from.parent.isTextblock &&
    $from.parent.content.size === 0 &&
    $from.node(-1).childCount === 1 &&
    $from.node(-1).type.spec.isolating === true
  );
}

/** Selects the gadget next to the caret, instead of deleting it. */
function _selectNeighbor(options: {
  state: EditorState;
  dispatch: Dispatch;
  side: "before" | "after";
}): boolean {
  const { state, dispatch, side } = options;
  const { $from, empty } = state.selection;
  const { parent, depth } = $from;
  const isAtEdge =
    side === "before"
      ? $from.parentOffset === 0
      : $from.parentOffset === parent.content.size;
  if (!empty || !parent.isTextblock || !isAtEdge || depth === 0) {
    return false;
  }
  const position = side === "before" ? $from.before() : $from.after();
  const $edge = state.doc.resolve(position);
  const neighbor = side === "before" ? $edge.nodeBefore : $edge.nodeAfter;
  // The shared shortcuts already delete a blank line before a block.
  if (!neighbor?.isAtom || !neighbor.isBlock || parent.content.size === 0) {
    return false;
  }
  const start = side === "before" ? position - neighbor.nodeSize : position;
  dispatch(state.tr.setSelection(NodeSelection.create(state.doc, start)));
  return true;
}

function _deleteTowards(options: {
  view: EditorView;
  side: "before" | "after";
}): boolean {
  const { state, dispatch } = options.view;
  const selectedPosition = _isAloneAndBlank(state)
    ? state.selection.$from.before()
    : getSelectedBlock(state)?.from;
  if (selectedPosition === undefined) {
    return (
      hasKeptBlock(state) ||
      _selectNeighbor({
        state,
        dispatch: options.view.dispatch,
        side: options.side,
      }) ||
      joinAdjacentListItem({
        state,
        dispatch: options.view.dispatch,
        side: options.side,
      })
    );
  }
  const { tr } = state;
  removeDataPageBlock(tr, selectedPosition);
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Copies the selected gadget, leaves it where it is, and says so. A gadget only
 * goes away when someone deletes it, so cutting and then forgetting to paste
 * never loses a map.
 */
function _copyInsteadOfCut(options: {
  view: EditorView;
  event: ClipboardEvent;
}): boolean {
  const { view, event } = options;
  const selected = getSelectedBlock(view.state);
  // A row or a box is taken away with the gadgets in it, and undo returns it.
  const staysInPlace = selected
    ? selected.node.isAtom
    : hasKeptBlock(view.state);
  if (!staysInPlace) {
    return false;
  }
  event.preventDefault();
  if (event.clipboardData) {
    const { dom, text } = view.serializeForClipboard(
      view.state.selection.content(),
    );
    event.clipboardData.clearData();
    event.clipboardData.setData("text/html", dom.innerHTML);
    event.clipboardData.setData("text/plain", text);
    notifySuccess(t`Copied. It stays here until you delete it.`);
  }
  return true;
}

/** Ignores text from dictation, an emoji picker, or a spelling fix. */
function _ignoreInput(options: {
  view: EditorView;
  event: InputEvent;
}): boolean {
  const { view, event } = options;
  if (
    !(isGuardedSelection(view.state) && event.inputType.startsWith("insert")) &&
    !(
      !getSelectedBlock(view.state) &&
      hasKeptBlock(view.state) &&
      event.inputType.startsWith("delete")
    )
  ) {
    return false;
  }
  event.preventDefault();
  return true;
}

/** Pages out of editing for a moment, to end an input method's composition. */
const refusingViews = new WeakSet<EditorView>();

/**
 * Stops an input method from composing while a whole block is selected. It
 * would write into the text beside the block, and the browser does not let us
 * refuse that. Taking the page out of editing for a moment ends it.
 */
function _refuseComposition(view: EditorView): boolean {
  const { selection, doc } = view.state;
  if (refusingViews.has(view) || !isGuardedSelection(view.state)) {
    return refusingViews.has(view);
  }
  refusingViews.add(view);
  view.dom.contentEditable = "false";
  setTimeout(() => {
    refusingViews.delete(view);
    if (!view.isDestroyed) {
      view.dom.contentEditable = String(view.editable);
      // The browser has put its caret into the text beside the block.
      if (selection instanceof NodeSelection) {
        selectDataPageBlock(view, selection.from);
      } else if (view.state.doc === doc) {
        view.dispatch(view.state.tr.setSelection(selection));
        view.focus();
      }
    }
  });
  return true;
}

/**
 * Keeps blocks from being lost by accident. While a whole block is selected,
 * typing does nothing and pasting adds below it. Backspace and Delete remove
 * it, but only select a gadget that is next to the caret. Cutting a gadget
 * copies it. Enter goes into a selected text block, or starts a line below
 * anything else.
 */
export const BlockGuards = Extension.create({
  name: "blockGuards",
  priority: PRIORITY,
  addKeyboardShortcuts() {
    const { editor } = this;
    const enter = () => {
      const { state } = editor;
      const { dispatch } = editor.view;
      return (
        _editText({ state, dispatch }) ||
        _startTextBelow({ state, dispatch }) ||
        hasKeptBlock(state)
      );
    };
    const deleteBefore = () => {
      return _deleteTowards({ view: editor.view, side: "before" });
    };
    const deleteAfter = () => {
      return _deleteTowards({ view: editor.view, side: "after" });
    };
    return {
      Enter: enter,
      "Shift-Enter": enter,
      "Mod-Enter": enter,
      Backspace: deleteBefore,
      "Mod-Backspace": deleteBefore,
      "Shift-Backspace": deleteBefore,
      Delete: deleteAfter,
      "Mod-Delete": deleteAfter,
      ...(isMacOS() || isiOS()
        ? {
            "Ctrl-h": deleteBefore,
            "Alt-Backspace": deleteBefore,
            "Ctrl-d": deleteAfter,
            "Ctrl-Alt-Backspace": deleteAfter,
            "Alt-Delete": deleteAfter,
            "Alt-d": deleteAfter,
          }
        : {}),
    };
  },
  addProseMirrorPlugins: () => {
    return [
      new Plugin({
        key: new PluginKey("blockGuards"),
        props: {
          handleTextInput: (view) => {
            return isGuardedSelection(view.state);
          },
          handleDrop: (_view, _event, slice, moved) => {
            return !moved && hasLockedBlock(slice.content);
          },
          handlePaste: (view, event, slice) => {
            return pageStartPastes.has(event)
              ? _pasteAtPageStart(view, slice)
              : _pasteBelow({ view, slice });
          },
          handleDOMEvents: {
            cut: (view, event) => {
              return _copyInsteadOfCut({ view, event });
            },
            beforeinput: (view, event) => {
              return _ignoreInput({ view, event });
            },
            compositionstart: _refuseComposition,
            // Otherwise the editor would wait for the refused one to end.
            compositionupdate: _refuseComposition,
          },
        },
      }),
    ];
  },
});
