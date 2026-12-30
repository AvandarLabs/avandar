import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { Logger } from "@/utils/Logger";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetDataRequest } from "../GadgetDataSource.types";

/**
 * Opens a saved block once to provide the validated data inputs used by its
 * cache entry and loader. Invalid settings produce an unready request, which
 * the loader rejects before checking sources or executing a query.
 */
export function makeGadgetDataRequestFromBlock(
  block: Readonly<Pick<DataPageDocument.GadgetBlock, "kind" | "settings">>,
): GadgetDataRequest {
  let descriptor: ReturnType<typeof GadgetDescriptors.openBlock>;
  try {
    descriptor = GadgetDescriptors.openBlock(block);
  } catch (error) {
    Logger.error(error, { devMsg: "Opening gadget data failed" });
  }
  return {
    kind: block.kind,
    isReady: descriptor?.isReady ?? false,
    sources: descriptor?.sources ?? {
      datasetIds: [],
      caseTypeIds: [],
      mapIds: [],
    },
    loadRequest: descriptor?.loadRequest ?? { type: "unsupported" },
  };
}
