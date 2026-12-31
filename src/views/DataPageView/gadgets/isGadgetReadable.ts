import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** Whether this version of the app can draw a gadget, for reading a page. */
export function isGadgetReadable(
  gadget: Readonly<DataPageDocument.GadgetBlock>,
): boolean {
  return (
    (import.meta.env.DEV && gadget.kind === "sample") ||
    GadgetDescriptors.openBlock(gadget) !== undefined
  );
}
