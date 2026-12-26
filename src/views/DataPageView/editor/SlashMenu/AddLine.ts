import { Plugin, PluginKey, Selection } from "@tiptap/pm/state";
import {
  applyDocDiff,
  getLineEditKind,
  isUntouchedPlaceholder,
} from "@/views/DataPageView/editor/SlashMenu/addLineHistory";
import { removeDataPageBlock } from "@/views/DataPageView/editor/removeDataPageBlock";
import type { Range } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { Mapping } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";

const ADD_LINE_META = "dataPageAddLine";
const PROMOTE_META = "dataPageAddLinePromote";
const promoteKey = new PluginKey<PendingPromotion | null>("addLinePromotion");
const pluginKeys = new WeakMap<EditorView, PluginKey>();
type PendingPromotion = Readonly<{ line: OpenLine; preDoc: ProseMirrorNode }>;
type OpenLine = {
  hasTemporaryQuery: boolean;
  id: string | null;
  isNew: boolean;
  originalHint: string | null;
  previousSelectionPos: number;
};
const openLines = new WeakMap<EditorView, OpenLine>();
function _findPosition(options: {
  doc: ProseMirrorNode;
  line: OpenLine;
}): number | undefined {
  const { doc, line } = options;
  if (line.id === null) {
    return undefined;
  }
  let found: number | undefined;
  doc.descendants((node, position) => {
    if (node.attrs.id === line.id) {
      found = position;
      return false;
    }
    return found === undefined;
  });
  return found;
}
function _removeLine(options: {
  tr: Transaction;
  line: OpenLine;
}): Transaction {
  const { tr, line } = options;
  const position = _findPosition({ doc: tr.doc, line });
  const node = position === undefined ? null : tr.doc.nodeAt(position);
  if (position === undefined || !node) {
    return tr;
  }
  if (line.isNew) {
    removeDataPageBlock(tr, position);
  } else {
    if (node.content.size > 0)
      tr.delete(position + 1, position + node.nodeSize - 1);
    if (line.originalHint !== null) {
      tr.setNodeAttribute(position, "hint", line.originalHint);
    }
  }
  return tr;
}

type InsertTemporarySlashOptions = {
  view: EditorView;
  mappedPos: number;
  targetNode: ProseMirrorNode;
  previousPos: number;
  mapping: Mapping | undefined;
};
function _insertTemporarySlash(options: InsertTemporarySlashOptions): void {
  const { view, mappedPos, targetNode, previousPos, mapping } = options;
  const { tr, schema } = view.state;
  const isBlank =
    targetNode.type.name === "paragraph" && targetNode.content.size === 0;
  const linePosition = isBlank ? mappedPos : mappedPos + targetNode.nodeSize;
  if (!isBlank) {
    tr.insert(linePosition, schema.nodes.paragraph!.create());
  }
  tr.setSelection(Selection.near(tr.doc.resolve(linePosition + 1)));
  tr.insertText("/");
  const mappedPreviousPos = tr.mapping.map(
    mapping?.map(previousPos) ?? previousPos,
    1,
  );
  view.dispatch(
    tr
      .setMeta(ADD_LINE_META, true)
      .setMeta("addToHistory", false)
      .scrollIntoView(),
  );
  openLines.set(view, {
    hasTemporaryQuery: false,
    id: view.state.doc.nodeAt(linePosition)?.attrs.id ?? null,
    isNew: !isBlank,
    originalHint: isBlank ? (targetNode.attrs.hint ?? null) : null,
    previousSelectionPos: mappedPreviousPos,
  });
  view.focus();
}
function _removeUntouchedLine(
  view: EditorView,
  line: OpenLine,
  position: number,
  node: ProseMirrorNode,
): Mapping | undefined {
  const selection = view.state.selection;
  const isCaretInLine =
    selection.empty &&
    selection.from >= position &&
    selection.to <= position + node!.nodeSize;
  const tr = _removeLine({ tr: view.state.tr, line });
  if (!tr.docChanged) {
    return undefined;
  }
  if (isCaretInLine && line.isNew) {
    const previous = Math.min(
      Math.max(0, tr.mapping.map(line.previousSelectionPos, -1)),
      tr.doc.content.size,
    );
    tr.setSelection(Selection.near(tr.doc.resolve(previous), -1));
  } else if (!isCaretInLine) {
    tr.setSelection(selection.map(tr.doc, tr.mapping));
  }
  view.dispatch(tr.setMeta(ADD_LINE_META, true).setMeta("addToHistory", false));
  return tr.mapping;
}
function _promoteLine({
  view,
  line,
  preDoc,
  keepClosed,
}: PendingPromotion & { view: EditorView; keepClosed: boolean }): void {
  openLines.delete(view);
  const finalDoc = view.state.doc;
  const finalSelection = view.state.selection;
  const key = pluginKeys.get(view);
  if (!line.isNew) {
    const pos = _findPosition({ doc: finalDoc, line });
    const node = pos === undefined ? null : finalDoc.nodeAt(pos);
    if (pos !== undefined && node?.content.size === 0) {
      const candidate = view.state.tr;
      if (line.originalHint !== null)
        candidate.setNodeAttribute(pos, "hint", line.originalHint);
      if (candidate.doc.eq(preDoc)) {
        view.dispatch(
          candidate
            .setMeta(ADD_LINE_META, true)
            .setMeta("addToHistory", false)
            .setMeta(PROMOTE_META, null),
        );
        return;
      }
    }
  }
  const revert = applyDocDiff({ tr: view.state.tr, targetDoc: preDoc })
    .setMeta(ADD_LINE_META, true)
    .setMeta("addToHistory", false)
    .setMeta(PROMOTE_META, null);
  if (keepClosed && key) revert.setMeta(key, { exit: true });
  view.dispatch(revert);
  const commit = applyDocDiff({
    tr: view.state.tr,
    targetDoc: finalDoc,
  }).setMeta(PROMOTE_META, null);
  if (keepClosed && key) commit.setMeta(key, { exit: true });
  commit.setSelection(Selection.fromJSON(commit.doc, finalSelection.toJSON()));
  view.dispatch(commit);
}

/** The line the plus beside a block makes to open the add menu in. */
export const AddLine = {
  /** Opens the add menu below a block, or in a blank line. */
  open: (view: EditorView, position: number): void => {
    const targetNode = view.state.doc.nodeAt(position);
    if (!targetNode) {
      return;
    }
    const previous = openLines.get(view);
    if (
      previous &&
      _findPosition({ doc: view.state.doc, line: previous }) === position
    ) {
      view.focus();
      return;
    }
    const previousPos =
      previous?.previousSelectionPos ?? view.state.selection.from;
    const mapping = AddLine.close({ view });
    const mapped = mapping?.mapResult(position) ?? {
      pos: position,
      deleted: false,
    };
    if (mapped.deleted || view.state.doc.nodeAt(mapped.pos) !== targetNode) {
      return;
    }
    _insertTemporarySlash({
      view,
      mappedPos: mapped.pos,
      targetNode,
      previousPos,
      mapping,
    });
  },
  /** Removes an unused menu line while preserving subsequent edits. */
  close: ({
    view,
    exceptRange,
  }: Readonly<{ view: EditorView; exceptRange?: Range }>):
    | Mapping
    | undefined => {
    const line = openLines.get(view);
    if (line && exceptRange && !view.isDestroyed) {
      const position = _findPosition({ doc: view.state.doc, line });
      const node =
        position === undefined ? null : view.state.doc.nodeAt(position);
      if (
        position !== undefined &&
        node &&
        exceptRange.from >= position &&
        exceptRange.to <= position + node.nodeSize
      ) {
        return undefined;
      }
    }
    openLines.delete(view);
    if (!line || view.isDestroyed) {
      return undefined;
    }
    const position = _findPosition({ doc: view.state.doc, line });
    const node =
      position === undefined ? null : view.state.doc.nodeAt(position);
    if (position === undefined || !node) return undefined;
    if (isUntouchedPlaceholder(node))
      return _removeUntouchedLine(view, line, position, node);
    if (line.hasTemporaryQuery) {
      const preDoc = _removeLine({ tr: view.state.tr, line }).doc;
      _promoteLine({ view, line, preDoc, keepClosed: true });
    }
    return undefined;
  },
  /** Removes an untouched temporary line before inserting a menu item. */
  prepareForChoice: ({
    view,
    range,
  }: Readonly<{ view: EditorView; range: Range }>): number | undefined => {
    const line = openLines.get(view);
    openLines.delete(view);
    if (!line) {
      return undefined;
    }
    const position = _findPosition({ doc: view.state.doc, line });
    const node =
      position === undefined ? null : view.state.doc.nodeAt(position);
    if (
      position === undefined ||
      !node ||
      (!line.hasTemporaryQuery && !isUntouchedPlaceholder(node)) ||
      range.from !== position + 1 ||
      range.to !== position + node.nodeSize - 1
    ) {
      return undefined;
    }
    const tr = _removeLine({ tr: view.state.tr, line });
    const mappedPosition = tr.mapping.map(position, -1);
    const $pos = tr.doc.resolve(mappedPosition);
    const cleanPosition = line.isNew
      ? $pos.nodeBefore
        ? mappedPosition - $pos.nodeBefore.nodeSize
        : 0
      : mappedPosition;
    view.dispatch(
      tr.setMeta(ADD_LINE_META, true).setMeta("addToHistory", false),
    );
    return cleanPosition;
  },
  /** Whether the open add line contains only its temporary slash. */
  isUntouched: (view: EditorView): boolean => {
    const line = openLines.get(view);
    const position = line && _findPosition({ doc: view.state.doc, line });
    return (
      position !== undefined &&
      isUntouchedPlaceholder(view.state.doc.nodeAt(position))
    );
  },
  /** Cancels the current temporary search. */
  cancel: (view: EditorView): boolean => {
    const line = openLines.get(view);
    const position = line && _findPosition({ doc: view.state.doc, line });
    const node =
      position === undefined ? null : view.state.doc.nodeAt(position);
    if (
      !line ||
      position === undefined ||
      !node ||
      (!line.hasTemporaryQuery && !isUntouchedPlaceholder(node))
    )
      return false;
    openLines.delete(view);
    _removeUntouchedLine(view, line, position, node);
    return true;
  },
  /** Tracks temporary search edits and promotes lasting edits to history. */
  createPlugin: ({
    pluginKey,
    isSearch,
  }: Readonly<{
    pluginKey: PluginKey;
    isSearch: (query: string) => boolean;
  }>): Plugin => {
    let currentView: EditorView | undefined;
    return new Plugin({
      key: promoteKey,
      state: {
        init: () => null,
        apply: (tr, previous) =>
          tr.getMeta(PROMOTE_META) !== undefined
            ? tr.getMeta(PROMOTE_META)
            : tr.getMeta("appendedTransaction")
              ? previous
              : null,
      },
      filterTransaction: (tr, state) => {
        const line = currentView && openLines.get(currentView);
        if (
          !line ||
          !tr.docChanged ||
          tr.getMeta(ADD_LINE_META) ||
          tr.getMeta("history$")
        )
          return true;
        const position = _findPosition({ doc: state.doc, line });
        const node = position === undefined ? null : state.doc.nodeAt(position);
        if (position === undefined || !node) return true;
        const kind = getLineEditKind({
          tr,
          position,
          nodeSize: node.nodeSize,
          lineId: line.id,
          isSearch,
        });
        if (kind === "search") {
          line.hasTemporaryQuery = true;
          tr.setMeta(ADD_LINE_META, true).setMeta("addToHistory", false);
        } else if (kind === "promote") {
          const preDoc = _removeLine({ tr: state.tr, line }).doc;
          tr.setMeta(ADD_LINE_META, true)
            .setMeta("addToHistory", false)
            .setMeta(PROMOTE_META, { line, preDoc });
        }
        return true;
      },
      view: (view) => {
        currentView = view;
        pluginKeys.set(view, pluginKey);
        return {
          update: (updatedView) => {
            const pending = promoteKey.getState(updatedView.state);
            if (pending)
              _promoteLine({
                view: updatedView,
                ...pending,
                keepClosed: false,
              });
          },
          destroy: () => {
            openLines.delete(view);
            pluginKeys.delete(view);
          },
        };
      },
    });
  },
  /** Returns whether a transaction only updates the temporary add line. */
  isTemporaryTransaction: (tr: Transaction): boolean => {
    return tr.getMeta(ADD_LINE_META) === true;
  },
  /** Returns the document with any unused temporary add line removed. */
  getCleanDoc: (view: EditorView): ProseMirrorNode => {
    const line = openLines.get(view);
    const position = line && _findPosition({ doc: view.state.doc, line });
    const node =
      position === undefined ? null : view.state.doc.nodeAt(position);
    return line && (line.hasTemporaryQuery || isUntouchedPlaceholder(node))
      ? _removeLine({ tr: view.state.tr, line }).doc
      : view.state.doc;
  },
};
