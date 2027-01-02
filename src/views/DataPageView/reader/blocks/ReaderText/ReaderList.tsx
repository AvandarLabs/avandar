import { ReaderInline } from "../ReaderInline";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { getReaderBlockProps } from "../getReaderBlockProps";
import type { ReactNode } from "react";

type Props = {
  list: DataPageDocument.List;
  blockProps?: ReturnType<typeof getReaderBlockProps>;
};

/** Draws the entries, numbering and nested lists of a ReaderText list. */
export function ReaderList({ list, blockProps }: Readonly<Props>): ReactNode {
  const Tag = list.ordered ? "ol" : "ul";
  return (
    <Tag {...blockProps} start={list.ordered ? list.start : undefined}>
      {list.items.map(({ content, lists }, index) => {
        return (
          <li key={index}>
            <p>
              <ReaderInline content={content} />
            </p>
            {lists?.map((nested, nestedIndex) => {
              return <ReaderList key={nestedIndex} list={nested} />;
            })}
          </li>
        );
      })}
    </Tag>
  );
}
