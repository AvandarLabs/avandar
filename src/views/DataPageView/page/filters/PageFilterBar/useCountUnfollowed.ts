import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { makeGadgetDataRequestFromBlock } from "@/views/DataPageView/gadgets/data/makeGadgetDataRequestFromBlock";
import { makeGadgetResultQueryKey } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { countUnfollowedBlocks } from "@/views/DataPageView/page/filters/countUnfollowedBlocks/countUnfollowedBlocks";
import { ChartResultMatch } from "@/views/DataPageView/page/filters/useBlockFilterScope/ChartResultMatch";
import { useSourceFields } from "@/views/DataPageView/page/filters/useSourceFields/useSourceFields";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const ROOT_ROUTE = getRouteApi("__root__");

/** A block's result without filters, if something on screen holds it. */
function _useHeldResult(
  data: GadgetDataSource,
): (block: DataPageDocument.GadgetBlock) => QueryResult.T | undefined {
  const { user } = ROOT_ROUTE.useRouteContext();
  const client = useQueryClient();
  return (block) => {
    return ChartResultMatch.getRows(
      client.getQueryData<GadgetLoad>(
        makeGadgetResultQueryKey({
          dataKey: data.key,
          actorId: user?.id,
          request: makeGadgetDataRequestFromBlock(block),
          filters: [],
        }),
      ),
    );
  };
}

/**
 * Counts the blocks that do not follow one filter under some choices. Zero
 * until the fields of the page's data are read.
 */
export function useCountUnfollowed({
  data,
  blocks,
  filters,
  sources,
}: Readonly<{
  data: GadgetDataSource;
  blocks: readonly DataPageDocument.GadgetBlock[];
  filters: readonly DataPageDocument.Filter[];
  sources: GadgetSources;
}>): (choices: FilterChoices, filterId: string) => number {
  // Read ahead of any choice, so that the count is known as one is made.
  const { fields } = useSourceFields({
    data,
    sources,
    isEnabled: filters.length > 0,
  });
  const getResult = _useHeldResult(data);
  return (choices, filterId) => {
    return fields
      ? countUnfollowedBlocks({
          blocks,
          filters,
          fields,
          choices,
          filterId,
          getResult,
        })
      : 0;
  };
}
