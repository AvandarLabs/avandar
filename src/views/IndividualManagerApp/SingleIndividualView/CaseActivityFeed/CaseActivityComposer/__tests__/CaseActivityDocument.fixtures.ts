import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";

/** A document of one paragraph that holds `text`. */
export function makeDocumentFromText(text: string): RichTextDocument.T {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}
