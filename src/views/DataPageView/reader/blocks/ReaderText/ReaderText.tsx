import { match } from "ts-pattern";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots";
import { getReaderBlockProps } from "../getReaderBlockProps";
import { ReaderInline } from "../ReaderInline";
import { ReaderCode } from "./ReaderCode";
import { ReaderList } from "./ReaderList";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = { block: DataPageDocument.TextBlock };
const HEADING_TAGS = { 1: "h2", 2: "h3", 3: "h4", 4: "h5" } as const;

/** Draws the headings, prose, lists and separators in ReaderBlock. */
export function ReaderText({ block: inputBlock }: Readonly<Props>): ReactNode {
  const props = getReaderBlockProps({ block: inputBlock });
  return match(inputBlock)
    .with({ type: "paragraph" }, (block) => {
      return (
        <p {...props}>
          <ReaderInline content={block.content} />
        </p>
      );
    })
    .with({ type: "heading" }, (block) => {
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
    })
    .with({ type: "quote" }, (block) => {
      return (
        <blockquote {...props} data-cite={block.cite}>
          <ReaderInline content={block.content} />
        </blockquote>
      );
    })
    .with({ type: "list" }, (block) => {
      return <ReaderList list={block.list} blockProps={props} />;
    })
    .with({ type: "code" }, (block) => {
      return (
        <pre {...props}>
          <ReaderCode code={block.code} />
        </pre>
      );
    })
    .with({ type: "divider" }, () => {
      return <hr {...props} />;
    })
    .exhaustive();
}
