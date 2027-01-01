import { mergeAttributes, Node } from "@tiptap/core";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  createDataPageNodeAttributes,
  PAGE_ID_ATTRIBUTE,
} from "@/views/DataPageView/document/createDataPageNodeAttributes";
import type { DataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";

const { WIDTH_UNITS } = DataPageDocument;

/** How tall an area is when nobody has said so. */
const DEFAULT_HEIGHT_PX = 380;

function _isWholeFrom(min: number): (value: unknown) => boolean {
  return (value) => {
    return Number.isSafeInteger(value) && Number(value) >= min;
  };
}

/** An area of the page where items sit anywhere and may overlap. */
const CanvasAreaNode = Node.create({
  name: "canvasArea",
  group: "pageBlock",
  content: "canvasItem*",
  isolating: true,
  draggable: false,
  addAttributes: () => {
    return createDataPageNodeAttributes({
      height: { defaultValue: DEFAULT_HEIGHT_PX, isValid: _isWholeFrom(1) },
    });
  },
  parseHTML: () => {
    return [{ tag: "div[data-page-canvas]" }];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-page-canvas": "" }),
      0,
    ];
  },
});

/** Something placed on a canvas area. Later ones lie on top of earlier ones. */
const CanvasItemNode = Node.create({
  name: "canvasItem",
  content: "cellBlock+",
  isolating: true,
  draggable: false,
  addAttributes: () => {
    return {
      id: PAGE_ID_ATTRIBUTE,
      ...createDataPageNodeAttributes({
        x: {
          defaultValue: 0,
          isValid: (value) => {
            return _isWholeFrom(0)(value) && Number(value) < WIDTH_UNITS;
          },
        },
        y: { defaultValue: 0, isValid: _isWholeFrom(0) },
        width: { defaultValue: WIDTH_UNITS / 2, isValid: _isWholeFrom(1) },
        height: { defaultValue: 120, isValid: _isWholeFrom(1) },
      }),
    };
  },
  parseHTML: () => {
    return [{ tag: "div[data-page-canvas-item]" }];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-page-canvas-item": "" }),
      0,
    ];
  },
});

type CanvasBlock = DataPageDocument.CanvasBlock;

/**
 * Converts canvas areas and their items between stored pages and editor nodes.
 * DataPageBlockAdapters registers it for loading and saving canvas blocks.
 */
export const CanvasBlockAdapter: DataPageBlockAdapter<CanvasBlock> = {
  blockType: "canvas",
  nodes: [CanvasAreaNode, CanvasItemNode],
  nodeNames: ["canvasArea"],
  traits: { canBeWide: true },
  toNode: ({ height, items }, { makeNodes }) => {
    return {
      type: "canvasArea",
      attrs: { height },
      content: items.map(({ blocks, ...attrs }) => {
        return {
          type: "canvasItem",
          attrs,
          content: makeNodes(blocks, "cell"),
        };
      }),
    };
  },
  fromNode: ({ attrs = {}, content = [] }, { makeBlocks, makeId }) => {
    return {
      type: "canvas",
      height: attrs.height,
      items: content.map((item) => {
        const { id, x, y, width, height } = item.attrs ?? {};
        return {
          id: id ?? makeId(),
          x,
          // A pasted or older item may stick out. Readers never see that.
          width: Math.min(width, WIDTH_UNITS - x),
          y,
          height,
          blocks: makeBlocks(
            item.content ?? [],
          ) as DataPageDocument.CellBlock[],
        };
      }),
    };
  },
};
