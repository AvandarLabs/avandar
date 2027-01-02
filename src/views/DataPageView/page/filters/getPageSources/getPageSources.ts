import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";

/** Gives filter bars each source once per block that reads it. */
export function getPageSources(
  blocks: readonly DataPageDocument.GadgetBlock[],
): GadgetSources {
  const sources = blocks.flatMap((block) => {
    const opened = GadgetDescriptors.openBlock(block);
    return opened ? [opened.sources] : [];
  });
  return {
    datasetIds: sources.flatMap(({ datasetIds }) => {
      return datasetIds;
    }),
    caseTypeIds: sources.flatMap(({ caseTypeIds }) => {
      return caseTypeIds;
    }),
    mapIds: sources.flatMap(({ mapIds }) => {
      return mapIds;
    }),
  };
}
