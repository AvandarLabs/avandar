import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor.ts";
import { MapGadgetDescriptor } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor.ts";
import { NumberGadgetDescriptor } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor.ts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { AnyGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";

const GADGET_DESCRIPTORS: readonly AnyGadgetDescriptor[] = [
  ChartGadgetDescriptor,
  NumberGadgetDescriptor,
  MapGadgetDescriptor,
];

/** Finds gadget descriptors for opening stored blocks, such as when publishing. */
export const GadgetDescriptors = {
  all: GADGET_DESCRIPTORS,
  get: (kind: string): AnyGadgetDescriptor | undefined => {
    return GADGET_DESCRIPTORS.find((descriptor) => {
      return descriptor.kind === kind;
    });
  },
  openBlock: (block: Pick<DataPageDocument.GadgetBlock, "kind" | "settings">) => {
    return GadgetDescriptors.get(block.kind)?.open(block.settings);
  },
};
