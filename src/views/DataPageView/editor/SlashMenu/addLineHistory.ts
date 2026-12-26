import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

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
  if (start === null || end === null) return tr;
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
      )
        touched = true;
      if (oldStart < from || oldEnd > to) outside = true;
    });
  });
  if (!touched) return "outside";
  const newPos = tr.mapping.map(position, -1);
  const newEnd = tr.mapping.map(position + nodeSize, 1);
  const node = tr.doc.nodeAt(newPos);
  const text = node?.firstChild;
  if (
    !outside &&
    !tr.getMeta("paste") &&
    lineId !== null &&
    node?.attrs.id === lineId &&
    newPos + node.nodeSize === newEnd &&
    node.type.name === "paragraph" &&
    node.childCount === 1 &&
    text?.isText &&
    text.marks.length === 0 &&
    text.text?.startsWith("/") &&
    isSearch(text.text.slice(1))
  )
    return "search";
  return "promote";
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
