import { useQuery } from "@avandar/query-hooks";
import { getRouteApi } from "@tanstack/react-router";
import type {
  GadgetSources,
  SourceFields,
} from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const ROOT_ROUTE = getRouteApi("__root__");

/**
 * Reads which fields the data behind some sources has, for example to tell
 * which filters a block can follow.
 */
export function useSourceFields({
  data,
  sources,
  isEnabled,
}: Readonly<{
  data: GadgetDataSource;
  sources: GadgetSources;
  isEnabled: boolean;
}>): {
  fields: SourceFields | undefined;
  isLoading: boolean;
  hasFailed: boolean;
  retry: () => void;
} {
  const { user } = ROOT_ROUTE.useRouteContext();
  const [fields, , query] = useQuery({
    enabled: isEnabled,
    /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
       While not wanted it holds no list, so the next read is a new one. */
    queryKey: [
      "data-page-source-fields",
      data.key,
      user?.id,
      isEnabled ? sources : "released",
    ],
    queryFn: () => {
      return data.getFields(sources);
    },
    gcTime: 0,
    meta: { persist: false },
  });
  const hasFailed = isEnabled && !fields && query.isError;
  return {
    fields,
    isLoading: isEnabled && !fields && !hasFailed,
    hasFailed,
    retry: () => {
      void query.refetch();
    },
  };
}
