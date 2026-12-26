import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** Whether this version of the app can draw a gadget, for reading a page. */
export function isGadgetReadable(
  gadget: Readonly<DataPageDocument.GadgetBlock>,
): boolean {
  return GadgetViews.get(gadget.kind) !== undefined;
}
