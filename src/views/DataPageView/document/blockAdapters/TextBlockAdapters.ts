import { ListAdapter } from "@/views/DataPageView/document/blockAdapters/ListAdapter";
import { InlineAdapter } from "@/views/DataPageView/document/InlineAdapter/InlineAdapter";
import { QuoteBlock } from "@/views/DataPageView/document/QuoteBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type {
  AnyDataPageBlockAdapter,
  DataPageBlockAdapter,
} from "@/views/DataPageView/document/DataPageBlockAdapter.types";
import type { JSONContent } from "@tiptap/core";

type TextBlockOf<TType extends DataPageDocument.TextBlock["type"]> = Extract<
  DataPageDocument.TextBlock,
  { type: TType }
>;

/** A field of the page's form, left out when the editor holds null for it. */
function _optional<TName extends string>(
  options: Readonly<{ node: JSONContent; name: TName }>,
): Partial<Record<TName, string>> {
  const { node, name } = options;
  const value: string | null = node.attrs?.[name] ?? null;
  return (value === null ? {} : { [name]: value }) as Partial<
    Record<TName, string>
  >;
}

const ParagraphAdapter: DataPageBlockAdapter<TextBlockOf<"paragraph">> = {
  blockType: "paragraph",
  nodes: [],
  nodeNames: ["paragraph"],
  traits: { canAlign: true },
  toNode: ({ content, hint = null }) => {
    return {
      type: "paragraph",
      attrs: { hint },
      content: InlineAdapter.toNodes(content),
    };
  },
  fromNode: (node) => {
    return {
      type: "paragraph",
      content: InlineAdapter.fromNode(node),
      ..._optional({ node, name: "hint" }),
    };
  },
};

const HeadingAdapter: DataPageBlockAdapter<TextBlockOf<"heading">> = {
  blockType: "heading",
  nodes: [],
  nodeNames: ["heading"],
  traits: { canAlign: true },
  toNode: ({ level, content, hint = null }) => {
    return {
      type: "heading",
      attrs: { level, hint },
      content: InlineAdapter.toNodes(content),
    };
  },
  fromNode: (node) => {
    return {
      type: "heading",
      level: node.attrs?.level,
      content: InlineAdapter.fromNode(node),
      ..._optional({ node, name: "hint" }),
    };
  },
};

const QuoteAdapter: DataPageBlockAdapter<TextBlockOf<"quote">> = {
  blockType: "quote",
  nodes: [QuoteBlock],
  nodeNames: ["quote"],
  traits: { canAlign: true },
  toNode: ({ content, cite = null, hint = null }) => {
    return {
      type: "quote",
      attrs: { cite, hint },
      content: InlineAdapter.toNodes(content),
    };
  },
  fromNode: (node) => {
    return {
      type: "quote",
      content: InlineAdapter.fromNode(node),
      ..._optional({ node, name: "cite" }),
      ..._optional({ node, name: "hint" }),
    };
  },
};

const ListBlockAdapter: DataPageBlockAdapter<TextBlockOf<"list">> = {
  blockType: "list",
  nodes: [],
  nodeNames: ["bulletList", "orderedList"],
  traits: { canAlign: true },
  toNode: ({ list }) => {
    return ListAdapter.toNode(list);
  },
  fromNode: (node) => {
    return { type: "list", list: ListAdapter.fromNode(node) };
  },
};

const CodeAdapter: DataPageBlockAdapter<TextBlockOf<"code">> = {
  blockType: "code",
  nodes: [],
  nodeNames: ["codeBlock"],
  traits: { canAlign: true },
  toNode: ({ code, language = null }) => {
    return {
      type: "codeBlock",
      attrs: { language },
      content: code ? [{ type: "text", text: code }] : [],
    };
  },
  fromNode: (node) => {
    const code = (node.content ?? [])
      .map(({ text = "" }) => {
        return text;
      })
      .join("");
    return { type: "code", code, ..._optional({ node, name: "language" }) };
  },
};

const DividerAdapter: DataPageBlockAdapter<TextBlockOf<"divider">> = {
  blockType: "divider",
  nodes: [],
  nodeNames: ["horizontalRule"],
  traits: { canAlign: true },
  toNode: () => {
    return { type: "horizontalRule" };
  },
  fromNode: () => {
    return { type: "divider" };
  },
};

/** One adapter for each block people type in, and for the divider. */
export const TextBlockAdapters: readonly AnyDataPageBlockAdapter[] = [
  ParagraphAdapter,
  HeadingAdapter,
  QuoteAdapter,
  ListBlockAdapter,
  CodeAdapter,
  DividerAdapter,
];
