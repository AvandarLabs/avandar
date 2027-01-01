import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import { prop } from "@avandar/utils";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Mapping } from "@tiptap/pm/transform";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { limitListDepth } from "@/views/DataPageView/editor/limitListDepth/limitListDepth";
import { splitDataPageBlock } from "@/views/DataPageView/editor/splitDataPageBlock";
import { toggleDataPageList } from "@/views/DataPageView/editor/toggleDataPageList/toggleDataPageList";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

const LIST_NODE_NAMES = ["bulletList", "orderedList"];

type PlacedNode = { node: ProseMirrorNode; position: number };

/** Every node that has an id: blocks, and the columns or items they are in. */
function _getNodesWithIds(doc: ProseMirrorNode): PlacedNode[] {
  const nodes: PlacedNode[] = [];
  doc.descendants((node, position) => {
    if ("id" in node.attrs) {
      nodes.push({ node, position });
    }
    // A list inside a list is part of it, not a block of its own.
    return !LIST_NODE_NAMES.includes(node.type.name);
  });
  return nodes;
}

/** A page of the locked blocks alone. Their ids cannot change. */
function _getLockedPage(doc: ProseMirrorNode): DataPageDocument.T {
  const lockedBlocks: DataPageDocument.Block[] = [];
  doc.descendants((node) => {
    if (node.type.name === "lockedBlock") {
      lockedBlocks.push(node.attrs.block);
    }
  });
  return { ...DataPageDocument.makeEmpty(), blocks: lockedBlocks };
}

/**
 * The ids of filters in locked blocks. Reading the page back finds the gadgets
 * that are locked only because this version cannot draw them.
 */
function _getLockedFilterIds(doc: ProseMirrorNode): string[] {
  const result = DataPageDocument.fromJson(
    DataPageDocument.toJson(_getLockedPage(doc)),
  );
  return result.status === "ready"
    ? DataPageDocument.getGadgetBlocks(result.document).flatMap(
        ({ ownFilters = [] }) => {
          return ownFilters.map(prop("id"));
        },
      )
    : [];
}

/**
 * Gives a gadget's own filter a new id when another filter has the same one,
 * as in the copy of a gadget. A page where two filters share an id cannot be
 * stored or opened.
 */
function _assignFilterIds(options: {
  tr: Transaction;
  nodes: PlacedNode[];
}): void {
  const { tr, nodes } = options;
  const gadgets = nodes.filter(({ node }) => {
    return (node.attrs.ownFilters ?? []).length > 0;
  });
  if (gadgets.length === 0) {
    return;
  }
  const pageFilters: DataPageDocument.Filter[] = tr.doc.attrs.filters;
  const takenIds = new Set([
    ...pageFilters.map(prop("id")),
    ..._getLockedFilterIds(tr.doc),
  ]);
  gadgets.forEach(({ node, position }) => {
    const filters: DataPageDocument.Filter[] = node.attrs.ownFilters;
    const ids = filters.map(({ id }) => {
      const freeId = takenIds.has(id) ? uuid() : id;
      takenIds.add(freeId);
      return freeId;
    });
    const hasNewId = filters.some(({ id }, index) => {
      return id !== ids[index];
    });
    if (hasNewId) {
      tr.setNodeAttribute(
        position,
        "ownFilters",
        filters.map((filter, index) => {
          return { ...filter, id: ids[index]! };
        }),
      );
    }
  });
}

/** Names every block that has no id, or repeats one that is taken. */
function _assignIds(options: { tr: Transaction; nodes: PlacedNode[] }): void {
  const { tr, nodes } = options;
  const takenIds = new Set(DataPageDocument.getIds(_getLockedPage(tr.doc)));
  nodes.forEach(({ node, position }) => {
    const id: string | null = node.attrs.id;
    if (id === null || takenIds.has(id)) {
      tr.setNodeAttribute(position, "id", uuid());
      return;
    }
    takenIds.add(id);
  });
}

function _isBlank(node: ProseMirrorNode): boolean {
  const line = node.type.name === "listItem" ? node.firstChild : node;
  return line?.content.size === 0;
}

/** Takes the hint off a blank line that now has text. */
function _dropUsedHints(options: {
  tr: Transaction;
  oldDoc: ProseMirrorNode;
  mapping: Mapping;
}): void {
  const { tr, oldDoc, mapping } = options;
  const oldPositions: number[] = [];
  oldDoc.descendants((node, position) => {
    if ((node.attrs.hint ?? null) !== null && _isBlank(node)) {
      oldPositions.push(position);
    }
  });
  if (oldPositions.length === 0) {
    return;
  }
  const hintedAt = new Map<number, ProseMirrorNode>();
  tr.doc.descendants((node, position) => {
    if ((node.attrs.hint ?? null) !== null) {
      hintedAt.set(position, node);
    }
  });
  oldPositions.forEach((oldPosition) => {
    const position = mapping.map(oldPosition);
    const node = hintedAt.get(position);
    if (node && !_isBlank(node)) {
      setBlockAttributes(tr, { position, attributes: { hint: null } });
    }
  });
}

function _repair(options: {
  transactions: readonly Transaction[];
  oldState: EditorState;
  newState: EditorState;
}): Transaction | null {
  const { transactions, oldState, newState } = options;
  // Undo restores a page that was already in order.
  const isEdit = transactions.some((transaction) => {
    return transaction.docChanged && !transaction.getMeta("history$");
  });
  if (!isEdit) {
    return null;
  }
  const mapping = new Mapping(
    transactions.flatMap((transaction) => {
      return transaction.mapping.maps;
    }),
  );
  const { tr } = newState;
  _dropUsedHints({ tr, oldDoc: oldState.doc, mapping });
  limitListDepth(tr);
  PageRows.normalize(tr);
  mapping.appendMapping(tr.mapping);
  const newNodes = _getNodesWithIds(tr.doc);
  const nodeAt = new Map(
    newNodes.map(({ node, position }) => {
      return [position, node];
    }),
  );
  const preserved = new Set<number>();
  _getNodesWithIds(oldState.doc).forEach(({ node, position }) => {
    const mapped = mapping.mapResult(position, 1);
    if (!mapped.deleted && nodeAt.get(mapped.pos)?.eq(node)) {
      preserved.add(mapped.pos);
    }
  });
  const preservedNodes: PlacedNode[] = [];
  const otherNodes: PlacedNode[] = [];
  newNodes.forEach((placed) => {
    (preserved.has(placed.position) ? preservedNodes : otherNodes).push(placed);
  });
  const nodes = [...preservedNodes, ...otherNodes];
  _assignIds({ tr, nodes });
  _assignFilterIds({ tr, nodes });
  return tr.docChanged ? tr : null;
}

/**
 * Keeps a page storable after every edit, however it was made: typing,
 * splitting, moving, or pasting. Every block and every filter has an id of its
 * own, a row has two columns or more that fill it, and a hint goes once someone
 * writes in its place. The repairs join the edit's undo step.
 */
export const DataPageUpkeep = Extension.create({
  name: "dataPageUpkeep",
  addCommands: () => {
    return {
      splitBlock: splitDataPageBlock,
      toggleBulletList: () => {
        return toggleDataPageList("bulletList");
      },
      toggleOrderedList: () => {
        return toggleDataPageList("orderedList");
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("dataPageUpkeep"),
        appendTransaction: (transactions, oldState, newState) => {
          return _repair({ transactions, oldState, newState });
        },
      }),
    ];
  },
});
