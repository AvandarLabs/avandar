import { InlineAdapter } from "@/views/DataPageView/document/InlineAdapter/InlineAdapter";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { JSONContent } from "@tiptap/core";

function _toNode(list: Readonly<DataPageDocument.List>): JSONContent {
  return {
    type: list.ordered ? "orderedList" : "bulletList",
    ...(list.ordered ? { attrs: { start: list.start ?? null } } : {}),
    content: list.items.map(({ content, hint = null, lists = [] }) => {
      return {
        type: "listItem",
        attrs: { hint },
        content: [
          { type: "paragraph", content: InlineAdapter.toNodes(content) },
          ...lists.map(_toNode),
        ],
      };
    }),
  };
}

function _fromNode(node: Readonly<JSONContent>): DataPageDocument.List {
  const start: number | null = node.attrs?.start ?? null;
  return {
    ordered: node.type === "orderedList",
    ...(start === null ? {} : { start }),
    items: (node.content ?? []).map((item) => {
      const [line = {}, ...lists] = item.content ?? [];
      const hint: string | null = item.attrs?.hint ?? null;
      return {
        content: InlineAdapter.fromNode(line),
        ...(hint === null ? {} : { hint }),
        ...(lists.length > 0 ? { lists: lists.map(_fromNode) } : {}),
      };
    }),
  };
}

/**
 * Lists between the page's form and the editor's. The editor wraps each
 * entry's text in a paragraph, which the page's form leaves out.
 */
export const ListAdapter = {
  /** The editor's list for a list and everything nested in it. */
  toNode: _toNode,

  /** The page's list for an editor's list. */
  fromNode: _fromNode,
};
