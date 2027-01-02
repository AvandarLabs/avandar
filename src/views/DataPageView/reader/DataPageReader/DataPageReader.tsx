import { useElementSize, useMergedRef } from "@mantine/hooks";
import { useId, useMemo, useRef } from "react";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument";
import { ReaderContext } from "../ReaderContext";
import { useHighlightTile } from "../useHighlightTile/useHighlightTile";
import classes from "./DataPageReader.module.css";
import { ReaderPageContent } from "./ReaderPageContent";
import type { Reader } from "../ReaderContext";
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

/** Renders a saved data page for reading or printing with supplied data. */
export function DataPageReader(props: Readonly<Props>): ReactNode {
  const { document, tileId, notice, footer, onChoicesChange } = props;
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
  const reader = useReaderValue({ ...props, filters });
  return (
    <ReaderContext.Provider value={reader}>
      {notice}
      <article
        ref={article}
        className={classes.dataPageReader}
        aria-labelledby={titleId}
      >
        <ReaderPageContent
          reader={reader}
          titleId={titleId}
          pageWidth={pageWidth}
          readerDocument={readerDocument}
          onChoicesChange={onChoicesChange}
          footer={footer}
        />
      </article>
    </ReaderContext.Provider>
  );
}
