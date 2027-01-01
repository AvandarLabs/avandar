import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst/joinUndoBurst";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const BLOCK_MENU_META = "dataPageBlockMenuAction";

/** Inputs for running a block action from the block menu or shortcuts. */
export type RunBlockActionOptions = {
  view: EditorView;
  interactions: PageInteractions;
  action: BlockAction;
  getTargetPosition?: (context: BlockActionContext) => number;
  keepMenuOpen?: boolean;
};

function _isBlockMenuTransaction(tr: Transaction): boolean {
  return tr.getMeta(BLOCK_MENU_META) === true;
}

function _getBlockActionContext(
  state: EditorState,
): BlockActionContext | undefined {
  const position = getDataPageBlockPosition(state.selection);
  const node =
    position === undefined
      ? undefined
      : (state.doc.nodeAt(position) ?? undefined);
  return position !== undefined &&
    node !== undefined &&
    state.selection.to <= position + node.nodeSize
    ? { state, position, node }
    : undefined;
}

/** A context with what only the screen can tell about its layout. */
function _withLayout({
  view,
  context,
}: {
  view: EditorView;
  context: BlockActionContext;
}): BlockActionContext {
  const { state, position, node } = context;
  const areaPosition =
    node.type.name === "canvasArea"
      ? position
      : CanvasItems.getPlace({ doc: state.doc, position })?.areaPosition;
  const isStacked =
    areaPosition !== undefined &&
    PageMeasure.isStackedArea({ view, position: areaPosition });
  return { ...context, isStacked };
}

function _getViewContext(view: EditorView): BlockActionContext | undefined {
  const context = _getBlockActionContext(view.state);
  return context && _withLayout({ view, context });
}

function _restoreTextSelection(options: {
  tr: Transaction;
  action: BlockAction;
  context: BlockActionContext;
  priorSelection: EditorState["selection"];
}): number | undefined {
  const { tr, action, context, priorSelection } = options;
  const movedTo =
    tr.selection instanceof NodeSelection ? tr.selection.from : undefined;
  const shouldRestore =
    action.group === "move" &&
    movedTo !== undefined &&
    priorSelection instanceof TextSelection;
  if (!shouldRestore) {
    return undefined;
  }
  const shift = movedTo - context.position;
  tr.setSelection(
    TextSelection.create(
      tr.doc,
      priorSelection.anchor + shift,
      priorSelection.head + shift,
    ),
  );
  return movedTo;
}

type AnnounceActionOptions = {
  view: EditorView;
  interactions: PageInteractions;
  action: BlockAction;
  context: BlockActionContext;
  restoredAt: number | undefined;
};

function _announceAction(options: AnnounceActionOptions): void {
  const { view, interactions, action, context, restoredAt } = options;
  if (!action.announce) {
    return;
  }
  const movedNode =
    restoredAt !== undefined
      ? (view.state.doc.nodeAt(restoredAt) ?? undefined)
      : undefined;
  const after =
    restoredAt !== undefined &&
    movedNode !== undefined &&
    movedNode.attrs.id === context.node.attrs.id
      ? { state: view.state, position: restoredAt, node: movedNode }
      : _getBlockActionContext(view.state);
  if (after) {
    interactions.announce(
      action.announce(_withLayout({ view, context: after })),
    );
  }
}

function _runBlockAction(options: Readonly<RunBlockActionOptions>): boolean {
  const { view, interactions, action, getTargetPosition } = options;
  const asked = _getBlockActionContext(view.state);
  AddLine.close({ view });
  const baseContext = _getBlockActionContext(view.state);
  if (!baseContext || baseContext.node.attrs.id !== asked?.node.attrs.id) {
    return false;
  }
  const position = getTargetPosition?.(baseContext) ?? baseContext.position;
  const node = view.state.doc.nodeAt(position);
  if (!node) {
    return false;
  }
  const context = _withLayout({
    view,
    context: { state: view.state, position, node },
  });
  const priorSelection = view.state.selection;
  const { tr } = view.state;
  if (!action.apply(tr, context)) {
    return false;
  }
  const restoredAt = _restoreTextSelection({
    tr,
    action,
    context,
    priorSelection,
  });
  if (options.keepMenuOpen) {
    tr.setMeta(BLOCK_MENU_META, true);
  }
  const name = `${action.id}-${context.node.attrs.id}`;
  view.dispatch(
    (action.isOneUndo
      ? joinUndoBurst({ view, tr, name })
      : closeHistory(tr)
    ).scrollIntoView(),
  );
  _announceAction({ view, interactions, action, context, restoredAt });
  return true;
}

/** Runs block menu and keyboard actions against the selected block. */
export const BlockActionRunner = {
  /** Whether this transaction belongs to an open block menu action. */
  isBlockMenuTransaction: _isBlockMenuTransaction,

  /** The block that actions apply to: the one selected, or around the caret. */
  getContext: _getBlockActionContext,

  /** `getContext` with what the screen adds, for offering actions. */
  getViewContext: _getViewContext,

  /**
   * Does something to the selected block, as one undo step, and has screen
   * readers say what changed. False when there was nothing to change. The
   * block menu and the shortcuts both use it. A line that the plus beside a
   * block has open goes away first, because it is not in the undo history.
   */
  run: _runBlockAction,
};
