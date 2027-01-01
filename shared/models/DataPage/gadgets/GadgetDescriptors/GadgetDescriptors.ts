import { EmbedGadgetDescriptor } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor.ts";
import { StaticTableGadgetDescriptor } from "$/models/DataPage/gadgets/StaticTableGadgetDescriptor/StaticTableGadgetDescriptor.ts";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor.ts";
import { MapGadgetDescriptor } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor.ts";
import { NumberGadgetDescriptor } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor.ts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type {
  AnyGadgetDescriptor,
  OpenedGadgetDescriptor,
} from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";

const GADGET_DESCRIPTORS: readonly AnyGadgetDescriptor[] = [
  EmbedGadgetDescriptor,
  StaticTableGadgetDescriptor,
  ChartGadgetDescriptor,
  NumberGadgetDescriptor,
  MapGadgetDescriptor,
];

/**
 * Finds gadget descriptors for opening stored blocks, such as when publishing.
 */
export const GadgetDescriptors = {
  /** Lists the descriptors available for stored gadgets. */
  all: GADGET_DESCRIPTORS,
  /** Finds the descriptor for a stored gadget kind. */
  get: (kind: string): AnyGadgetDescriptor | undefined => {
    return GADGET_DESCRIPTORS.find((descriptor) => {
      return descriptor.kind === kind;
    });
  },
  /** Validates a stored gadget block and opens its descriptor. */
  openBlock: (
    block: Pick<DataPageDocument.GadgetBlock, "kind" | "settings">,
  ): OpenedGadgetDescriptor | undefined => {
    return GadgetDescriptors.get(block.kind)?.open(block.settings);
  },
};
