import { Selection } from "@tiptap/pm/state";
import { removeDataPageBlock } from "@/views/DataPageView/editor/removeDataPageBlock";
import type { Range } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { Mapping } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";

const ADD_LINE_META = "dataPageAddLine";
type OpenLine = {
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

function _isUntouchedPlaceholder(
  node: ProseMirrorNode | null | undefined,
): boolean {
  return (
    node?.type.name === "paragraph" &&
    node.childCount === 1 &&
    node.firstChild?.isText === true &&
    node.firstChild.text === "/"
  );
}

function _removeLine(options: {
  tr: Transaction;
  line: OpenLine;
}): Transaction {
  const { tr, line } = options;
  const position = _findPosition({ doc: tr.doc, line });
  if (
    position === undefined ||
    !_isUntouchedPlaceholder(tr.doc.nodeAt(position))
  ) {
    return tr;
  }
  if (line.isNew) {
    removeDataPageBlock(tr, position);
  } else {
    tr.delete(position + 1, position + 2);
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
    id: view.state.doc.nodeAt(linePosition)?.attrs.id ?? null,
    isNew: !isBlank,
    originalHint: isBlank ? (targetNode.attrs.hint ?? null) : null,
    previousSelectionPos: mappedPreviousPos,
  });
  view.focus();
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
  close: ({ view, exceptRange }: Readonly<{ view: EditorView; exceptRange?: Range }>): Mapping | undefined => {
    const line = openLines.get(view);
    if (line && exceptRange && !view.isDestroyed) {
      const position = _findPosition({ doc: view.state.doc, line });
      const node = position === undefined ? null : view.state.doc.nodeAt(position);
      if (position !== undefined && node && exceptRange.from >= position && exceptRange.to <= position + node.nodeSize) {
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
    if (position === undefined || !_isUntouchedPlaceholder(node)) {
      return undefined;
    }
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
    view.dispatch(
      tr.setMeta(ADD_LINE_META, true).setMeta("addToHistory", false),
    );
    return tr.mapping;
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
    if (
      position === undefined ||
      range.from !== position + 1 ||
      range.to !== position + 2 ||
      !_isUntouchedPlaceholder(view.state.doc.nodeAt(position))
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
      _isUntouchedPlaceholder(view.state.doc.nodeAt(position))
    );
  },
  /** Returns whether a transaction only updates the temporary add line. */
  isTemporaryTransaction: (tr: Transaction): boolean => {
    return tr.getMeta(ADD_LINE_META) === true;
  },
  /** Returns the document with any unused temporary add line removed. */
  getCleanDoc: (view: EditorView): ProseMirrorNode => {
    const line = openLines.get(view);
    return line ? _removeLine({ tr: view.state.tr, line }).doc : view.state.doc;
  },
};
