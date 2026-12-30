import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageBlockAdapters } from "@/views/DataPageView/document/DataPageBlockAdapters";
import type { BlockPlace } from "@/views/DataPageView/document/DataPageBlockAdapter.types";
import type { JSONContent } from "@tiptap/core";

/** Fields every adapter leaves to this module. Null means there is none. */
const SHARED_FIELDS = ["spaceAbove", "align", "wide"] as const;

function _toEditorBlock(
  block: Readonly<DataPageDocument.Block>,
  place: BlockPlace = "page",
): JSONContent {
  const adapter = DataPageBlockAdapters.getByBlockType(block.type);
  if (!adapter || block.type === "unknown") {
    return { type: "lockedBlock", attrs: { block } };
  }
  const node = adapter.toNode(block as never, {
    place,
    makeNodes: (blocks, innerPlace) => {
      return blocks.map((inner) => {
        return _toEditorBlock(inner, innerPlace);
      });
    },
  });
  const sharedFields = Object.entries(block).filter(([name]) => {
    return (SHARED_FIELDS as readonly string[]).includes(name);
  });
  return {
    ...node,
    attrs: { ...node.attrs, id: block.id, ...Object.fromEntries(sharedFields) },
  };
}

function _fromEditorBlock(node: Readonly<JSONContent>): DataPageDocument.Block {
  const { type = "", attrs = {} } = node;
  if (type === "lockedBlock") {
    return attrs.block;
  }
  const adapter = DataPageBlockAdapters.getByNodeName(type);
  if (!adapter) {
    throw new Error(`The page format has no block for "${type}"`);
  }
  const ownFields = adapter.fromNode(node, {
    makeBlocks: (nodes) => {
      return nodes.map(_fromEditorBlock);
    },
    makeId: uuid,
  });
  const sharedFields = SHARED_FIELDS.filter((name) => {
    return (attrs[name] ?? null) !== null;
  }).map((name) => {
    return [name, attrs[name]];
  });
  // Upkeep gives every block an id. This covers a page nobody edited yet.
  return {
    ...ownFields,
    id: attrs.id ?? uuid(),
    ...Object.fromEntries(sharedFields),
  } as DataPageDocument.Block;
}

/**
 * The only module that knows both the stored page and the editor. A page is
 * loaded into the editor through `toEditor` and saved through `fromEditor`, so
 * replacing the editor means replacing this module. Nothing is lost between
 * them, except that neighboring text that looks alike is joined and formatting
 * is put in a fixed order.
 */
export const DataPageEditorAdapter = {
  /** The editor content that shows a stored page. */
  toEditor: (document: Readonly<DataPageDocument.T>): JSONContent => {
    const { header, style, filters, fieldLinks, blocks } = document;
    return {
      type: "doc",
      attrs: { header, style, filters, fieldLinks },
      content: blocks.map((block) => {
        return _toEditorBlock(block);
      }),
    };
  },

  /** The page to store for what the editor holds, from `getJSON()`. */
  fromEditor: (content: Readonly<JSONContent>): DataPageDocument.T => {
    const { header, style, filters, fieldLinks } = {
      ...DataPageDocument.makeEmpty(),
      ...content.attrs,
    };
    return {
      version: DataPageDocument.VERSION,
      header,
      style,
      filters,
      fieldLinks,
      blocks: (content.content ?? []).map(_fromEditorBlock),
    };
  },

  /** The editor node for one block, for adding it to an open page. */
  toEditorBlock: _toEditorBlock,

  /** The block for one editor node. */
  fromEditorBlock: _fromEditorBlock,
};
