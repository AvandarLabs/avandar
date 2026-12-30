import { mergeAttributes, Node } from "@tiptap/core";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  createDataPageNodeAttributes,
  PAGE_ID_ATTRIBUTE,
} from "@/views/DataPageView/document/createDataPageNodeAttributes";
import type { DataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";

/**
 * Columns side by side. It holds two or more, except inside an edit that is
 * not finished: `DataPageUpkeep` turns a row with one column back into its
 * blocks.
 */
const RowNode = Node.create({
  name: "row",
  group: "pageBlock",
  content: "column+",
  isolating: true,
  draggable: false,
  parseHTML: () => {
    return [{ tag: "div[data-page-row]" }];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return ["div", mergeAttributes(HTMLAttributes, { "data-page-row": "" }), 0];
  },
});

/** One column of a row. Not a block of its own, so nobody can select it. */
const ColumnNode = Node.create({
  name: "column",
  content: "cellBlock+",
  isolating: true,
  selectable: false,
  draggable: false,
  addAttributes: () => {
    return {
      id: PAGE_ID_ATTRIBUTE,
      ...createDataPageNodeAttributes({
        width: {
          defaultValue: DataPageDocument.WIDTH_UNITS / 2,
          isValid: (value) => {
            return (
              Number.isInteger(value) &&
              Number(value) > 0 &&
              Number(value) <= DataPageDocument.WIDTH_UNITS
            );
          },
        },
      }),
    };
  },
  parseHTML: () => {
    return [{ tag: "div[data-page-column]" }];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-page-column": "" }),
      0,
    ];
  },
});

/** Rows and their columns between the page's form and the editor's. */
export const RowBlockAdapter: DataPageBlockAdapter<DataPageDocument.RowBlock> =
  {
    blockType: "row",
    nodes: [RowNode, ColumnNode],
    nodeNames: ["row"],
    traits: { canBeWide: true },
    toNode: ({ columns }, { makeNodes }) => {
      return {
        type: "row",
        content: columns.map(({ id, width, blocks }) => {
          return {
            type: "column",
            attrs: { id, width },
            content: makeNodes(blocks, "cell"),
          };
        }),
      };
    },
    fromNode: ({ content = [] }, { makeBlocks, makeId }) => {
      return {
        type: "row",
        columns: content.map(({ attrs = {}, content: nodes = [] }) => {
          return {
            id: attrs.id ?? makeId(),
            width: attrs.width,
            blocks: makeBlocks(nodes) as DataPageDocument.CellBlock[],
          };
        }),
      };
    },
  };
