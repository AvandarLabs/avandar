import { Fragment } from "react";
import { isSafeLinkHref } from "$/models/RichTextDocument/RichTextDocument";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

function _applyMark(
  content: ReactNode,
  mark: DataPageDocument.Mark,
): ReactNode {
  switch (mark.type) {
    case "bold":
      return <strong>{content}</strong>;
    case "italic":
      return <em>{content}</em>;
    case "underline":
      return <u>{content}</u>;
    case "strike":
      return <s>{content}</s>;
    case "code":
      return <code>{content}</code>;
    case "link":
      return isSafeLinkHref(mark.attrs.href) ? (
        <a href={mark.attrs.href} target="_blank" rel="noopener noreferrer">
          {content}
        </a>
      ) : (
        content
      );
    default:
      return content;
  }
}

/** Draws the text, marks and line breaks for ReaderText and ReaderList. */
export function ReaderInline({
  content,
}: Readonly<{ content: readonly DataPageDocument.Inline[] }>): ReactNode {
  if (
    content.every((node) => {
      return node.type === "text" && node.text === "";
    })
  ) {
    return <br />;
  }
  return content.map((node, index) => {
    const inline =
      node.type === "hardBreak" ? (
        <br />
      ) : (
        (node.marks?.reduceRight<ReactNode>(_applyMark, node.text) ?? node.text)
      );
    return <Fragment key={index}>{inline}</Fragment>;
  });
}
