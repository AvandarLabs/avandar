import { useElementSize, useMergedRef } from "@mantine/hooks";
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
  onChoicesChange: (nextChoices: FilterChoices) => void;
  tileId?: string;
  notice?: ReactNode;
  footer?: ReactNode;
};

function useReaderDocument(document: DataPageDocument.T) {
  return useMemo(() => {
    const readerDocument = makeReaderDocument(document);
    return {
      ...readerDocument,
      gadgets: DataPageDocument.getGadgetBlocks(readerDocument),
      start: FilterChoices.fromDocument(document),
    };
  }, [document]);
}

type ReaderValueOptions = Pick<
  Reader,
  "data" | "mode" | "choices" | "filters"
> &
  Pick<Props, "onChoicesChange">;

function useReaderValue({
  data,
  mode,
  choices,
  filters,
  onChoicesChange,
}: Readonly<ReaderValueOptions>): Reader {
  return useMemo<Reader>(() => {
    return {
      data,
      mode,
      choices,
      filters,
      onChoose: (filterId, test) => {
        const nextChoices = { ...choices };
        if (test === undefined) {
          delete nextChoices[filterId];
        } else {
          nextChoices[filterId] = test;
        }
        onChoicesChange(nextChoices);
      },
    };
  }, [choices, data, filters, mode, onChoicesChange]);
}

type ReaderPageOptions = Pick<Props, "onChoicesChange" | "footer"> & {
  reader: Reader;
  titleId: string;
  pageWidth: number;
  readerDocument: ReturnType<typeof useReaderDocument>;
};

function _renderReaderPage({
  reader,
  titleId,
  pageWidth,
  readerDocument,
  onChoicesChange,
  footer,
}: Readonly<ReaderPageOptions>): ReactNode {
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
      <div className={cx(classes.part, textClasses.textBlocks)}>
        <ReaderBlocks blocks={blocks} isOnPage />
      </div>
      {footer != null ? (
        <footer className={classes.part}>{footer}</footer>
      ) : null}
    </DataPageFrame>
  );
}

/** Renders a saved data page for reading or printing with supplied data. */
export function DataPageReader(options: Readonly<Props>): ReactNode {
  const {
    document,
    data,
    mode,
    choices,
    onChoicesChange,
    tileId,
    notice,
    footer,
  } = options;
  const titleId = useId();
  const articleRef = useRef<HTMLElement>(null);
  const { ref: pageRef, width: pageWidth } = useElementSize<HTMLElement>();
  const article = useMergedRef(articleRef, pageRef);
  const readerDocument = useReaderDocument(document);
  const { filters } = readerDocument;
  // The measured width determines how many lines the filter bar takes.
  useHighlightTile(filters.length === 0 || pageWidth > 0 ? tileId : undefined, {
    place: "top",
    root: articleRef,
  });
  const reader = useReaderValue({
    data,
    mode,
    choices,
    filters,
    onChoicesChange,
  });
  return (
    <ReaderContext.Provider value={reader}>
      {notice}
      <article
        ref={article}
        className={classes.page}
        aria-labelledby={titleId}
        data-reader-page
      >
        {_renderReaderPage({
          reader,
          titleId,
          pageWidth,
          readerDocument,
          onChoicesChange,
          footer,
        })}
      </article>
    </ReaderContext.Provider>
  );
}
