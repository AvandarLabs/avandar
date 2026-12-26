import { removeDataPageBlock } from "@/views/DataPageView/editor/removeDataPageBlock";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Transaction metadata key marking temporary add-line updates. */
export const ADD_LINE_META = "dataPageAddLine";
/** Transaction metadata key marking a pending add-line promotion. */
export const PROMOTE_META = "dataPageAddLinePromote";

/** Tracked state for an open temporary add line. */
export type OpenAddLine = {
  hasTemporaryQuery: boolean;
  id: string | null;
  isNew: boolean;
  originalHint: string | null;
  previousSelectionPos: number;
};

type LineEditOptions = Readonly<{
  tr: Transaction;
  position: number;
  nodeSize: number;
  lineId: string | null;
  isSearch: (query: string) => boolean;
}>;

/** Changes a transaction's document to the target document. */
export function applyDocDiff({
  tr,
  targetDoc,
}: Readonly<{ tr: Transaction; targetDoc: ProseMirrorNode }>): Transaction {
  const start = tr.doc.content.findDiffStart(targetDoc.content);
  const end =
    start === null ? null : tr.doc.content.findDiffEnd(targetDoc.content);
  if (start === null || end === null) {
    return tr;
  }
  let endA = end.a;
  let endB = end.b;
  const overlap = start - Math.min(endA, endB);
  if (overlap > 0) {
    endA += overlap;
    endB += overlap;
  }
  tr.replace(start, endA, targetDoc.slice(start, endB));
  return tr;
}

type IsSearchParagraphOptions = {
  node: ProseMirrorNode | null;
  lineId: string | null;
  newPos: number;
  newEnd: number;
  isSearch: (query: string) => boolean;
};

function _isSearchParagraph({
  node,
  lineId,
  newPos,
  newEnd,
  isSearch,
}: Readonly<IsSearchParagraphOptions>): boolean {
  const text = node?.firstChild;
  return Boolean(
    lineId !== null &&
    node?.attrs.id === lineId &&
    newPos + node.nodeSize === newEnd &&
    node.type.name === "paragraph" &&
    node.childCount === 1 &&
    text?.isText &&
    text.marks.length === 0 &&
    text.text?.startsWith("/") &&
    isSearch(text.text.slice(1)),
  );
}

/** Classifies an edit against the temporary add line. */
export function getLineEditKind({
  tr,
  position,
  nodeSize,
  lineId,
  isSearch,
}: LineEditOptions): "outside" | "search" | "promote" {
  let touched = false;
  let outside = false;
  tr.mapping.maps.forEach((map, index) => {
    const mapping = index === 0 ? null : tr.mapping.slice(0, index);
    const from = mapping?.map(position, -1) ?? position;
    const to = mapping?.map(position + nodeSize, 1) ?? position + nodeSize;
    map.forEach((oldStart, oldEnd) => {
      if (
        oldStart === oldEnd
          ? oldStart > from && oldStart < to
          : oldStart < to && oldEnd > from
      ) {
        touched = true;
      }
      if (oldStart < from || oldEnd > to) {
        outside = true;
      }
    });
  });
  if (!touched) {
    return "outside";
  }
  const newPos = tr.mapping.map(position, -1);
  const newEnd = tr.mapping.map(position + nodeSize, 1);
  const node = tr.doc.nodeAt(newPos);
  if (
    !outside &&
    !tr.getMeta("paste") &&
    _isSearchParagraph({ node, lineId, newPos, newEnd, isSearch })
  ) {
    return "search";
  }
  return "promote";
}

/** Finds the position of an open add line in a document by its block ID. */
export function findAddLinePosition(options: {
  doc: ProseMirrorNode;
  line: OpenAddLine;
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

/** Removes or resets an open add line in a transaction. */
export function removeAddLine(options: {
  tr: Transaction;
  line: OpenAddLine;
}): Transaction {
  const { tr, line } = options;
  const position = findAddLinePosition({ doc: tr.doc, line });
  const node = position === undefined ? null : tr.doc.nodeAt(position);
  if (position === undefined || !node) {
    return tr;
  }
  if (line.isNew) {
    removeDataPageBlock(tr, position);
  } else {
    if (node.content.size > 0) {
      tr.delete(position + 1, position + node.nodeSize - 1);
    }
    if (line.originalHint !== null) {
      tr.setNodeAttribute(position, "hint", line.originalHint);
    }
  }
  return tr;
}

/** Restores a blank add line in place when its document is unchanged. */
export function restoreBlankLineIfUnchanged({
  view,
  line,
  preDoc,
}: Readonly<{
  view: EditorView;
  line: OpenAddLine;
  preDoc: ProseMirrorNode;
}>): boolean {
  const pos = findAddLinePosition({ doc: view.state.doc, line });
  const node = pos === undefined ? null : view.state.doc.nodeAt(pos);
  if (pos === undefined || node?.content.size !== 0) {
    return false;
  }
  const candidate = view.state.tr;
  if (line.originalHint !== null) {
    candidate.setNodeAttribute(pos, "hint", line.originalHint);
  }
  if (!candidate.doc.eq(preDoc)) {
    return false;
  }
  view.dispatch(
    candidate
      .setMeta(ADD_LINE_META, true)
      .setMeta("addToHistory", false)
      .setMeta(PROMOTE_META, null),
  );
  return true;
}

/** Whether a paragraph contains only the temporary slash. */
export function isUntouchedPlaceholder(
  node: ProseMirrorNode | null | undefined,
): boolean {
  return (
    node?.type.name === "paragraph" &&
    node.childCount === 1 &&
    node.firstChild?.isText === true &&
    node.firstChild.text === "/"
  );
}
