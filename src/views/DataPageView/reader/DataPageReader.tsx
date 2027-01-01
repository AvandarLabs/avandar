import { useElementSize } from "@mantine/hooks";
import cx from "clsx";
import { useId, useMemo, useRef } from "react";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument";
import textClasses from "../blocks/TextBlocks.module.css";
import { DataPageFrame } from "../page/DataPageFrame/DataPageFrame";
import { ReaderBlocks } from "./blocks/ReaderBlocks";
import classes from "./Reader.module.css";
import { ReaderContext } from "./ReaderContext";
import { ReaderFilterBar } from "./ReaderFilterBar";
import { ReaderHeader } from "./ReaderHeader";
import { useHighlightTile } from "./useHighlightTile/useHighlightTile";
import type { Reader } from "./ReaderContext";
import type { ReactNode } from "react";

type Props = Pick<Reader, "data" | "mode" | "choices"> & {
  document: DataPageDocument.T;
  onChoicesChange: (next: FilterChoices) => void;
  tileId?: string;
  notice?: ReactNode;
  footer?: ReactNode;
};

/** Renders a saved data page for reading or printing with supplied data. */
export function DataPageReader({
  document,
  data,
  mode,
  choices,
  onChoicesChange,
  tileId,
  notice,
  footer,
}: Readonly<Props>): ReactNode {
  const titleId = useId();
  const articleRef = useRef<HTMLElement>(null);
  const { ref: pageRef, width: pageWidth } = useElementSize<HTMLElement>();
  const { blocks, header, filters, style, gadgets, start } = useMemo(() => {
    const readerDocument = makeReaderDocument(document);
    return {
      ...readerDocument,
      gadgets: DataPageDocument.getGadgetBlocks(readerDocument),
      start: FilterChoices.fromDocument(document),
    };
  }, [document]);
  // The measured width determines how many lines the filter bar takes.
  useHighlightTile(filters.length === 0 || pageWidth > 0 ? tileId : undefined, {
    place: "top",
    root: articleRef,
  });
  const reader = useMemo<Reader>(() => {
    return {
      data,
      mode,
      choices,
      filters,
      onChoose: (filterId, test) => {
        const next = { ...choices };
        if (test === undefined) {
          delete next[filterId];
        } else {
          next[filterId] = test;
        }
        onChoicesChange(next);
      },
    };
  }, [choices, data, filters, mode, onChoicesChange]);
  return (
    <ReaderContext.Provider value={reader}>
      {notice}
      <article
        ref={(element) => {
          articleRef.current = element;
          pageRef(element);
        }}
        className={classes.page}
        aria-labelledby={titleId}
      >
        <DataPageFrame style={style}>
          <ReaderHeader header={header} titleId={titleId} />
          <ReaderFilterBar
            {...{ data, filters, choices, onChoose: reader.onChoose }}
            blocks={gadgets}
            pageWidth={pageWidth}
            start={start}
            onChoicesChange={onChoicesChange}
          />
          <div className={cx(classes.part, textClasses.textBlocks)}>
            <ReaderBlocks blocks={blocks} isOnPage />
          </div>
          {footer != null ? (
            <footer className={classes.part}>{footer}</footer>
          ) : null}
        </DataPageFrame>
      </article>
    </ReaderContext.Provider>
  );
}
