import { mergeAttributes, Node, textblockTypeInputRule } from "@tiptap/core";
import {
  createDataPageNodeAttributes,
  createFieldCheck,
} from "@/views/DataPageView/document/createDataPageNodeAttributes";

const canStore = createFieldCheck({ type: "quote", id: "quote", content: [] });

/**
 * A quote: one run of text with line breaks, and who said it. It is a text
 * block of its own because the page format stores a quote as text, where
 * Tiptap's blockquote wraps other blocks. Typing `> ` starts one.
 */
export const QuoteBlock = Node.create({
  name: "quote",
  group: "pageBlock cellBlock",
  content: "inline*",
  defining: true,
  addAttributes: () => {
    return createDataPageNodeAttributes({
      cite: { isValid: canStore("cite"), keepOnSplit: false },
    });
  },
  parseHTML: () => {
    return [{ tag: "blockquote" }];
  },
  renderHTML: ({ node, HTMLAttributes }) => {
    const { cite } = node.attrs;
    // The page's styles write it under the words.
    const attributes = cite ? { "data-cite": cite } : {};
    return ["blockquote", mergeAttributes(HTMLAttributes, attributes), 0];
  },
  addInputRules() {
    return [textblockTypeInputRule({ find: /^\s*>\s$/, type: this.type })];
  },
});
