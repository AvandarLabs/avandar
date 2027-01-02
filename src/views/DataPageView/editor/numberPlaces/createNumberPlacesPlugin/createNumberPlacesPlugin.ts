import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { getNumberPlaces } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces";
import { getNumberPlaceAttributes } from "@/views/DataPageView/blocks/getNumberPlaceAttributes";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

type PlacedNode = { node: ProseMirrorNode; position: number };

const pluginKey = new PluginKey<DecorationSet>("numberPlaces");

function _isNumber(node: ProseMirrorNode | undefined): boolean {
  return node?.type.name === "gadget" && node.attrs.kind === "number";
}

function _getChildren({ node, position }: PlacedNode): PlacedNode[] {
  const children: PlacedNode[] = [];
  node.forEach((child, offset) => {
    children.push({ node: child, position: position + 1 + offset });
  });
  return children;
}

/** Marks those of `nodes`, which follow each other, that sit two by two. */
function _markPairs({
  nodes,
  isNumber,
}: Readonly<{
  nodes: readonly PlacedNode[];
  isNumber: (node: ProseMirrorNode) => boolean;
}>): Decoration[] {
  const places = getNumberPlaces(
    nodes.map(({ node, position }) => {
      return { id: String(position), isNumber: isNumber(node) };
    }),
  );
  return nodes.flatMap(({ node, position }) => {
    const place = places.get(String(position));
    return place === undefined
      ? []
      : [
          Decoration.node(
            position,
            position + node.nodeSize,
            getNumberPlaceAttributes(place),
          ),
        ];
  });
}

function _markRow(row: PlacedNode): Decoration[] {
  const columns = _getChildren(row);
  return [
    // A column keeps a box of its own here, because dragging measures it. So a
    // column pairs as a whole when a number is all it has.
    ..._markPairs({
      nodes: columns,
      isNumber: (column) => {
        return (
          column.childCount === 1 && _isNumber(column.firstChild ?? undefined)
        );
      },
    }),
    ...columns.flatMap((column) => {
      return column.node.childCount === 1
        ? []
        : _markPairs({ nodes: _getChildren(column), isNumber: _isNumber });
    }),
  ];
}

function _createDecorations(doc: ProseMirrorNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, position) => {
    if (node.type.name === "row") {
      decorations.push(..._markRow({ node, position }));
    }
    return node.type.name === "container";
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Tells the page's CSS which headline numbers of a row sit side by side on a
 * narrow page, as readers on phones see them. Nothing of it is stored.
 */
export function createNumberPlacesPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: pluginKey,
    state: {
      init: (_config, { doc }) => {
        return _createDecorations(doc);
      },
      apply: (tr, previous) => {
        return tr.docChanged ? _createDecorations(tr.doc) : previous;
      },
    },
    props: {
      decorations: (state) => {
        return pluginKey.getState(state);
      },
    },
  });
}
