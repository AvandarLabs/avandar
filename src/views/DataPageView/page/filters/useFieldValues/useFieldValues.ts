import { useQuery } from "@avandar/query-hooks";
import { getRouteApi } from "@tanstack/react-router";
import { Logger } from "@/utils/Logger";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const ROOT_ROUTE = getRouteApi("__root__");
const NO_VALUES: string[] = [];

type UseFieldValuesResult = {
  values: string[];
  hasMore: boolean;
  isLoading: boolean;
  hasFailed: boolean;
  retry: () => void;
};

/** Reads the values a filter offers, narrowed by what a person searches for. */
export function useFieldValues({
  data,
  targets,
  search,
  limit,
}: Readonly<{
  data: GadgetDataSource;
  targets: readonly DataPageDocument.FieldTarget[];
  search?: string;
  limit: number;
}>): UseFieldValuesResult {
  const { user } = ROOT_ROUTE.useRouteContext();
  const [found, isLoading, query] = useQuery({
    queryKey: [
      "data-page-field-values",
      data.key,
      user?.id,
      targets,
      search,
      limit,
    ],
    queryFn: async () => {
      try {
        return await data.getFieldValues({ targets, search, limit });
      } catch (error) {
        Logger.error(error, { devMsg: "Loading filter values failed" });
        throw error;
      }
    },
    // A list being searched stays up until its next values are there.
    usePreviousDataAsPlaceholder: true,
    gcTime: 0,
    meta: { persist: false },
  });
  return {
    values: found?.values ?? NO_VALUES,
    hasMore: found?.hasMore ?? false,
    // The values of an earlier search stand in while the next ones load.
    isLoading: isLoading || query.isPlaceholderData,
    hasFailed: !found && query.isError,
    retry: () => {
      void query.refetch();
    },
  };
}
