import { getSchema } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { ColumnWidths } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Selection } from "@tiptap/pm/state";

/**
 * A page as a test writes it. `"a"` is a paragraph with the id and text "a",
 * `"#a"` is a gadget with the id "#a", `"?a"` is a block of a type that the
 * editor does not know, and `""` is a blank line.
 */
export type LayoutPart =
  | string
  | {
      row: LayoutPart[][];
      widths?: number[];
    }
  | { box: LayoutPart[] };

const schema = getSchema(createDataPageNodes());

function _toBlock(
  options: Readonly<{ part: LayoutPart; path: string }>,
): DataPageDocument.Block {
  const { part, path } = options;
  if (typeof part === "string" && part.startsWith("?")) {
    // Deliberately construct an unregistered block shape to test locked-block
    // fallback in DataPageEditorAdapter.toEditor.
    return { type: "mystery", id: part } as object as DataPageDocument.Block;
  }
  if (typeof part === "string") {
    return part.startsWith("#")
      ? { type: "gadget", id: part, kind: "sample", settings: { label: part } }
      : {
          type: "paragraph",
          id: part === "" ? `blank-${path}` : part,
          content: part === "" ? [] : [{ type: "text", text: part }],
        };
  }
  if ("box" in part) {
    return {
      type: "container",
      id: `box-${path}`,
      surface: "info",
      blocks: _toBlocks({ parts: part.box, path }),
    };
  }
  const widths = part.widths ?? ColumnWidths.makeEqual(part.row.length);
  return {
    type: "row",
    id: `row-${path}`,
    columns: part.row.map((parts, index) => {
      return {
        id: `column-${path}-${index}`,
        width: widths[index]!,
        blocks: _toBlocks({
          parts,
          path: `${path}-${index}`,
        }) as DataPageDocument.CellBlock[],
      };
    }),
  };
}

function _toBlocks(
  options: Readonly<{ parts: readonly LayoutPart[]; path: string }>,
): DataPageDocument.Block[] {
  const { parts, path } = options;
  return parts.map((part, index) => {
    return _toBlock({ part, path: `${path}-${index}` });
  });
}

/** The id of a block. One that cannot be read holds it inside. */
function _getLayoutBlockId(node: ProseMirrorNode): string {
  return node.attrs.id ?? node.attrs.block?.id;
}

function _describe(node: ProseMirrorNode): LayoutPart {
  if (node.type.name === "row") {
    return {
      row: node.children.map((column) => {
        return column.children.map(_describe);
      }),
    };
  }
  return BlockFit.isBox(node)
    ? { box: node.children.map(_describe) }
    : node.isAtom
      ? _getLayoutBlockId(node)
      : node.textContent;
}

function _open(page: DataPageDocument.T): ProseMirrorNode {
  return schema.nodeFromJSON(DataPageEditorAdapter.toEditor(page));
}

/** Builds pages for layout tests, and describes them after a change. */
export const LayoutPages = {
  /** The id of a block. One that cannot be read holds it inside. */
  getBlockId: _getLayoutBlockId,

  /** A stored page as an editor document. */
  open: _open,

  /** A page as an editor document, from a short description. */
  make: (parts: readonly LayoutPart[]): ProseMirrorNode => {
    return _open({
      ...DataPageDocument.makeEmpty(),
      blocks: _toBlocks({ parts, path: "page" }),
    });
  },

  /** What is where on a page, without widths. */
  describe: (doc: ProseMirrorNode): LayoutPart[] => {
    return doc.children.map(_describe);
  },

  /** Where the block with an id starts. */
  find: (doc: ProseMirrorNode, id: string): number => {
    let found = -1;
    doc.descendants((node, position) => {
      if (_getLayoutBlockId(node) === id) {
        found = position;
      }
    });
    return found;
  },

  /** The block that is selected whole, or undefined. */
  getSelected: (selection: Selection): LayoutPart | undefined => {
    return selection instanceof NodeSelection
      ? _describe(selection.node)
      : undefined;
  },
};
