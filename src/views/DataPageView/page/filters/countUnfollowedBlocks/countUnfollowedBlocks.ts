import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import {
  matchBlockToResult,
  needsResultColumns,
} from "@/views/DataPageView/page/filters/useBlockFilterScope/matchBlockToResult";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

/**
 * How many of a page's blocks cannot follow one filter that is in use. A chart
 * that only its result can tell this about is left out until there is one, as
 * it says nothing on screen either.
 */
export function countUnfollowedBlocks({
  blocks,
  filters,
  fields,
  choices,
  filterId,
  getResult,
}: Readonly<{
  blocks: readonly DataPageDocument.GadgetBlock[];
  filters: readonly DataPageDocument.Filter[];
  fields: SourceFields;
  choices: FilterChoices;
  filterId: string;

  /** A block's result without filters, when it is at hand. */
  getResult: (
    block: DataPageDocument.GadgetBlock,
  ) => QueryResult.T | undefined;
}>): number {
  return blocks.filter((block) => {
    let matched = block;
    if (needsResultColumns(GadgetDescriptors.openBlock(block))) {
      const result = getResult(block);
      if (!result) {
        return false;
      }
      matched = matchBlockToResult({ block, result });
    }
    return BlockFilterScope.get({
      block: matched,
      filters,
      choices,
      fields,
    }).skipped.some((skipped) => {
      return skipped.filterId === filterId;
    });
  }).length;
}
