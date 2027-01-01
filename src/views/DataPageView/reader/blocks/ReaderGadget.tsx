import { assertIsDefined } from "@avandar/utils";
import { useContext } from "react";
import { GadgetFrame } from "../../gadgets/GadgetFrame/GadgetFrame";
import { GadgetViews } from "../../gadgets/GadgetViews/GadgetViews";
import { useBlockFilterScope } from "../../page/filters/useBlockFilterScope/useBlockFilterScope";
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
  assertIsDefined(reader, "ReaderGadget requires ReaderContext");
  const { data, filters, choices, mode, onChoose } = reader;
  const { scope, isLoading, hasFailed, retry } = useBlockFilterScope({
    block,
    data,
    filters,
    choices,
  });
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
        {...{ data, mode, scope, filters, choices, onChoose }}
        isScopeLoading={isLoading}
        hasScopeFailed={hasFailed}
        retryScope={retry}
      />
    </div>
  );
}
