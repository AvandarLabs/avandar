import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { JSONContent } from "@tiptap/core";

/** The order formatting is stored in, whatever order it was applied in. */
const MARK_ORDER: ReadonlyArray<DataPageDocument.Mark["type"]> = [
  "link",
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
];

function _makeMark(mark: {
  type: string;
  attrs?: Record<string, unknown>;
}): DataPageDocument.Mark {
  return mark.type === "link"
    ? { type: "link", attrs: { href: String(mark.attrs?.href) } }
    : { type: mark.type as Exclude<DataPageDocument.Mark["type"], "link"> };
}

function _makeMarks(node: JSONContent): DataPageDocument.Mark[] {
  return (node.marks ?? []).map(_makeMark).sort((a, b) => {
    return MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type);
  });
}

/** Adds a run of text, joining it to the one before when they look alike. */
function _appendInline(
  inlines: DataPageDocument.Inline[],
  inline: DataPageDocument.Inline,
): DataPageDocument.Inline[] {
  const last = inlines.at(-1);
  if (
    last?.type === "text" &&
    inline.type === "text" &&
    JSON.stringify(last.marks) === JSON.stringify(inline.marks)
  ) {
    inlines[inlines.length - 1] = {
      ...last,
      text: `${last.text}${inline.text}`,
    };
  } else {
    inlines.push(inline);
  }
  return inlines;
}

/**
 * Text with its formatting, between the page's form and the editor's. The
 * page's form joins neighboring text that looks alike and fixes the order of
 * formatting, so the same text is always stored the same way.
 */
export const InlineAdapter = {
  /** The editor's nodes for the text of one block. */
  toNodes: (content: readonly DataPageDocument.Inline[]): JSONContent[] => {
    return content.map((inline) => {
      return { ...inline };
    });
  },

  /** The text of an editor node that holds text directly. */
  fromNode: (node: Readonly<JSONContent>): DataPageDocument.Inline[] => {
    return (node.content ?? [])
      .map((inline): DataPageDocument.Inline => {
        if (inline.type === "hardBreak") {
          return { type: "hardBreak" };
        }
        const marks = _makeMarks(inline);
        return {
          type: "text",
          text: inline.text ?? "",
          ...(marks.length > 0 ? { marks } : {}),
        };
      })
      .reduce(_appendInline, []);
  },
};
