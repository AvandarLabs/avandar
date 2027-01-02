import { match, P } from "ts-pattern";
import { ImageBlock } from "../../blocks/ImageBlock/ImageBlock";
import { getReaderBlockProps } from "./getReaderBlockProps";
import { ReaderCanvas } from "./ReaderCanvas";
import { ReaderContainer } from "./ReaderContainer";
import { ReaderGadget } from "./ReaderGadget/ReaderGadget";
import { ReaderRow } from "./ReaderRow";
import { ReaderText } from "./ReaderText/ReaderText";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { NumberPlace } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces";
import type { ReactNode } from "react";

type Props = {
  block: Exclude<DataPageDocument.Block, { type: "unknown" }>;
  isOnPage?: boolean;
  numberPlace?: NumberPlace;
};

const TEXT_BLOCK_TYPE = P.union(
  "paragraph",
  "heading",
  "quote",
  "list",
  "code",
  "divider",
);

/** Dispatches each readable block from ReaderBlocks to its renderer. */
export function ReaderBlock({
  block: inputBlock,
  isOnPage,
  numberPlace,
}: Readonly<Props>): ReactNode {
  return match(inputBlock)
    .with({ type: "row" }, (block) => {
      return <ReaderRow row={block} isOnPage={isOnPage} />;
    })
    .with({ type: "canvas" }, (block) => {
      return <ReaderCanvas canvas={block} isOnPage={isOnPage} />;
    })
    .with({ type: "container" }, (block) => {
      return <ReaderContainer container={block} />;
    })
    .with({ type: "gadget" }, (block) => {
      return (
        <ReaderGadget
          block={block}
          isOnPage={isOnPage}
          numberPlace={numberPlace}
        />
      );
    })
    .with({ type: "image" }, (block) => {
      return (
        <div {...getReaderBlockProps({ block, isOnPage })}>
          <ImageBlock block={block} />
        </div>
      );
    })
    .with({ type: TEXT_BLOCK_TYPE }, (block) => {
      return <ReaderText block={block} />;
    })
    .exhaustive();
}
