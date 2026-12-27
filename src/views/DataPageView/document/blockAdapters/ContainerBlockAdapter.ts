import { mergeAttributes, Node } from "@tiptap/core";
import {
  createDataPageNodeAttributes,
  createFieldCheck,
} from "@/views/DataPageView/document/createDataPageNodeAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";

type ContainerBlock =
  | DataPageDocument.ContainerBlock
  | DataPageDocument.CellContainerBlock;

const canStore = createFieldCheck({
  type: "container",
  id: "container",
  surface: "none",
  blocks: [{ type: "paragraph", id: "paragraph", content: [] }],
});

const CONTAINER_ATTRIBUTES = createDataPageNodeAttributes({
  surface: { defaultValue: "info", isValid: canStore("surface") },
  title: { isValid: canStore("title") },
  maxWidth: { isValid: canStore("maxWidth") },
});

/** A box around other blocks, such as a callout. On the page it holds rows. */
const ContainerNode = Node.create({
  name: "container",
  group: "pageBlock",
  content: "pageBlock+",
  isolating: true,
  draggable: false,
  addAttributes: () => {
    return CONTAINER_ATTRIBUTES;
  },
  parseHTML: () => {
    return [{ tag: 'div[data-page-box="page"]' }];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-page-box": "page" }),
      0,
    ];
  },
});

/**
 * The same box in a column, where it cannot hold rows. It may end up on the
 * page when its row is taken apart. `DataPageUpkeep` makes it a page box then.
 */
const CellContainerNode = ContainerNode.extend({
  name: "cellContainer",
  group: "pageBlock cellBlock",
  content: "cellBlock+",
  parseHTML: () => {
    return [{ tag: 'div[data-page-box="cell"]' }];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-page-box": "cell" }),
      0,
    ];
  },
});

/** Boxes between the page's form and the editor's. */
export const ContainerBlockAdapter: DataPageBlockAdapter<ContainerBlock> = {
  blockType: "container",
  nodes: [ContainerNode, CellContainerNode],
  nodeNames: ["container", "cellContainer"],
  traits: {},
  toNode: (block, { place, makeNodes }) => {
    const { surface, title = null, maxWidth = null, blocks } = block;
    return {
      type: place === "page" ? "container" : "cellContainer",
      attrs: { surface, title, maxWidth },
      content: makeNodes(blocks, place),
    };
  },
  fromNode: ({ attrs = {}, content = [] }, { makeBlocks }) => {
    const { surface, title = null, maxWidth = null } = attrs;
    return {
      type: "container",
      surface,
      ...(title === null ? {} : { title }),
      ...(maxWidth === null ? {} : { maxWidth }),
      blocks: makeBlocks(content) as DataPageDocument.CellBlock[],
    };
  },
};
