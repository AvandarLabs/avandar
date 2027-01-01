import cx from "clsx";
import { useId, useMemo } from "react";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument";
import textClasses from "../blocks/TextBlocks.module.css";
import { DataPageFrame } from "../page/DataPageFrame/DataPageFrame";
import { ReaderBlocks } from "./blocks/ReaderBlocks";
import classes from "./Reader.module.css";
import { ReaderContext } from "./ReaderContext";
import { ReaderHeader } from "./ReaderHeader";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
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
  notice,
  footer,
}: Readonly<Props>): ReactNode {
  const titleId = useId();
  const { blocks, header, filters, style } = useMemo(() => {
    return makeReaderDocument(document);
  }, [document]);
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
      <article className={classes.page} aria-labelledby={titleId}>
        <DataPageFrame style={style}>
          <ReaderHeader header={header} titleId={titleId} />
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
