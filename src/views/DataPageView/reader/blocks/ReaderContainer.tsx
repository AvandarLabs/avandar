import boxClasses from "../../blocks/ContainerBlock.module.css";
import rowClasses from "../../blocks/RowBlock.module.css";
import { getReaderBlockProps } from "./getReaderBlockProps";
import { ReaderBlocks } from "./ReaderBlocks";
import classes from "./ReaderContainer.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = {
  container: Extract<DataPageDocument.Block, { type: "container" }>;
};

/** Draws the styled box that a reader's blocks sit in. */
export function ReaderContainer({ container }: Readonly<Props>): ReactNode {
  const { blocks, maxWidth, surface, title } = container;
  return (
    <div
      {...getReaderBlockProps({
        block: container,
        className: boxClasses.containerBlock,
      })}
      data-reader-box=""
      data-surface={surface}
      data-max-width={maxWidth}
    >
      {title ? (
        <div className={classes.readerContainerTitle}>{title}</div>
      ) : null}
      <div className={rowClasses.rowBlockStack}>
        <ReaderBlocks blocks={blocks} />
      </div>
    </div>
  );
}
