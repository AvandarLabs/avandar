import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots";
import { getReaderBlockProps } from "../getReaderBlockProps";
import { ReaderInline } from "../ReaderInline";
import { ReaderList } from "./ReaderList";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = { block: DataPageDocument.TextBlock };
const HEADING_TAGS = { 1: "h2", 2: "h3", 3: "h4", 4: "h5" } as const;

/** Draws the headings, prose, lists and separators in ReaderBlock. */
export function ReaderText({ block }: Readonly<Props>): ReactNode {
  const props = getReaderBlockProps({ block });
  switch (block.type) {
    case "paragraph":
      return (
        <p {...props}>
          <ReaderInline content={block.content} />
        </p>
      );
    case "heading": {
      const Tag = HEADING_TAGS[block.level];
      return (
        <Tag
          {...props}
          data-heading={block.level}
          aria-hidden={EmptySpots.isBlankLine(block.content) || undefined}
        >
          <ReaderInline content={block.content} />
        </Tag>
      );
    }
    case "quote":
      return (
        <blockquote {...props} data-cite={block.cite}>
          <ReaderInline content={block.content} />
        </blockquote>
      );
    case "list":
      return <ReaderList list={block.list} blockProps={props} />;
    case "code":
      return (
        <pre {...props}>
          <code>
            {block.code}
            {block.code.endsWith("\n") && <br aria-hidden="true" />}
          </code>
        </pre>
      );
    case "divider":
      return <hr {...props} />;
  }
}
