import { Fragment } from "@tiptap/pm/model";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

/** Maximum list nesting depth allowed in a data page. */
export const MAX_DATA_PAGE_LIST_DEPTH = 100;

function _isList(node: ProseMirrorNode): boolean {
  return node.type.name === "bulletList" || node.type.name === "orderedList";
}

function _subtreeDepth(node: ProseMirrorNode): number {
  let max = 0;
  node.forEach((child) => {
    max = Math.max(max, (_isList(child) ? 1 : 0) + _subtreeDepth(child));
  });
  return max;
}

/**
 * Tells the list-item shortcut whether indenting keeps every selected item
 * storable.
 */
export function canSinkListItemWithinDepth(state: EditorState): boolean {
  let allowed = true;
  state.doc.nodesBetween(
    state.selection.from,
    state.selection.to,
    (node, position) => {
      if (node.type.name !== "listItem") {
        return;
      }
      const $position = state.doc.resolve(position);
      const depth = Array.from(
        { length: $position.depth + 1 },
        (_, depthIndex) => {
          return $position.node(depthIndex);
        },
      ).filter(_isList).length;
      if (depth + _subtreeDepth(node) > MAX_DATA_PAGE_LIST_DEPTH) {
        allowed = false;
      }
    },
  );
  return allowed;
}

function _flattenItems(list: ProseMirrorNode): ProseMirrorNode[] {
  const items: ProseMirrorNode[] = [];
  list.forEach((item) => {
    const children: ProseMirrorNode[] = [];
    item.forEach((child) => {
      if (!_isList(child)) {
        children.push(child);
      }
    });
    items.push(item.copy(Fragment.fromArray(children)));
    item.forEach((child) => {
      if (_isList(child)) {
        items.push(..._flattenItems(child));
      }
    });
  });
  return items;
}

function _boundList(options: {
  list: ProseMirrorNode;
  depth: number;
}): ProseMirrorNode {
  const { list, depth } = options;
  if (depth === MAX_DATA_PAGE_LIST_DEPTH) {
    return list.copy(Fragment.fromArray(_flattenItems(list)));
  }
  const items: ProseMirrorNode[] = [];
  list.forEach((item) => {
    const children: ProseMirrorNode[] = [];
    item.forEach((child) => {
      const nextChild = _isList(child)
        ? _boundList({ list: child, depth: depth + 1 })
        : child;
      children.push(nextChild);
    });
    items.push(item.copy(Fragment.fromArray(children)));
  });
  return list.copy(Fragment.fromArray(items));
}

/**
 * Keeps pasted or inserted lists within the storage depth while retaining
 * lines.
 */
export function limitListDepth(tr: Transaction): void {
  const lists: Array<{ position: number; node: ProseMirrorNode }> = [];
  tr.doc.descendants((node, position) => {
    if (!_isList(node)) {
      return true;
    }
    if (_subtreeDepth(node) > MAX_DATA_PAGE_LIST_DEPTH) {
      lists.push({ position, node });
    }
    return false;
  });
  lists.reverse().forEach(({ position, node }) => {
    tr.replaceWith(
      position,
      position + node.nodeSize,
      _boundList({ list: node, depth: 0 }),
    );
  });
}
