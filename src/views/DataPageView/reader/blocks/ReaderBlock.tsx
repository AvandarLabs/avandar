import { ImageBlock } from "../../blocks/ImageBlock/ImageBlock";
import { getReaderBlockProps } from "./getReaderBlockProps";
import { ReaderCanvas } from "./ReaderCanvas";
import { ReaderContainer } from "./ReaderContainer";
import { ReaderGadget } from "./ReaderGadget";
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

/** Dispatches each readable block from ReaderBlocks to its renderer. */
export function ReaderBlock({
  block,
  isOnPage,
  numberPlace,
}: Readonly<Props>): ReactNode {
  switch (block.type) {
    case "row":
      return <ReaderRow row={block} isOnPage={isOnPage} />;
    case "canvas":
      return <ReaderCanvas canvas={block} isOnPage={isOnPage} />;
    case "container":
      return <ReaderContainer container={block} />;
    case "gadget":
      return (
        <ReaderGadget
          block={block}
          isOnPage={isOnPage}
          numberPlace={numberPlace}
        />
      );
    case "image":
      return (
        <div {...getReaderBlockProps({ block, isOnPage })}>
          <ImageBlock block={block} />
        </div>
      );
    default:
      return <ReaderText block={block} />;
  }
}
