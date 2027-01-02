import textClasses from "../../blocks/TextBlocks.module.css";
import { DataPageFrame } from "../../page/DataPageFrame/DataPageFrame";
import { ReaderBlocks } from "../blocks/ReaderBlocks";
import { ReaderFilterBar } from "../ReaderFilterBar";
import { ReaderHeader } from "../ReaderHeader";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { Reader } from "../ReaderContext";
import type { ReactNode } from "react";

type Props = {
  onChoicesChange: (nextChoices: FilterChoices) => void;
  footer?: ReactNode;
  reader: Reader;
  titleId: string;
  pageWidth: number;
  readerDocument: DataPageDocument.T & {
    gadgets: ReturnType<typeof DataPageDocument.getGadgetBlocks>;
    start: FilterChoices;
  };
};

/** Draws the heading, filters, document and footer inside DataPageReader. */
export function ReaderPageContent({
  reader,
  titleId,
  pageWidth,
  readerDocument,
  onChoicesChange,
  footer,
}: Readonly<Props>): ReactNode {
  const { data, choices } = reader;
  const { blocks, header, filters, style, gadgets, start } = readerDocument;
  return (
    <DataPageFrame style={style}>
      <ReaderHeader header={header} titleId={titleId} />
      <ReaderFilterBar
        {...{ data, filters, choices, onChoose: reader.onChoose }}
        blocks={gadgets}
        pageWidth={pageWidth}
        start={start}
        onChoicesChange={onChoicesChange}
      />
      <div className={textClasses.textBlocks} data-reader-part="">
        <ReaderBlocks blocks={blocks} isOnPage />
      </div>
      {footer != null ? <footer data-reader-part="">{footer}</footer> : null}
    </DataPageFrame>
  );
}
