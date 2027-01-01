import { useContext } from "react";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { GadgetFrame } from "../../gadgets/GadgetFrame/GadgetFrame";
import { GadgetViews } from "../../gadgets/GadgetViews/GadgetViews";
import classes from "../Reader.module.css";
import { ReaderContext } from "../ReaderContext";
import { getReaderBlockProps } from "./getReaderBlockProps";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { NumberPlace } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces";
import type { ReactNode } from "react";

type Props = {
  block: DataPageDocument.GadgetBlock;
  isOnPage?: boolean;
  numberPlace?: NumberPlace;
};

/** Draws a named gadget using the data source of the page being read. */
export function ReaderGadget({
  block,
  isOnPage,
  numberPlace,
}: Readonly<Props>): ReactNode {
  const reader = useContext(ReaderContext);
  if (!reader) {
    throw new Error("ReaderGadget requires ReaderContext");
  }
  const { defaultHeight } = GadgetViews.get(block.kind) ?? {};
  return (
    <div
      {...getReaderBlockProps({
        block,
        isOnPage,
        numberPlace,
        usualHeight: defaultHeight,
        className: classes.gadget,
      })}
    >
      <GadgetFrame
        block={block}
        data={reader.data}
        mode={reader.mode}
        scope={BlockFilterScope.empty}
      />
    </div>
  );
}
