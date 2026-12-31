import { useDebouncedValue } from "@mantine/hooks";
import { useState } from "react";
import { useFieldValues } from "@/views/DataPageView/page/filters/useFieldValues/useFieldValues";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const SEARCH_PAUSE_MS = 300;

/** How many values are listed before a search is needed to find more. */
const ROW_LIMIT = 100;

type Options = {
  filter: Extract<
    DataPageDocument.Filter,
    { mode: "select_single" | "select_multi" }
  >;
  data: GadgetDataSource;
};

/**
 * The values to list: the only ones the filter offers when it names some,
 * and otherwise those of its data.
 */
function useOfferedValues({
  filter,
  data,
  search,
}: Options & { search: string }) {
  const isListed = filter.options.length > 0;
  const [settledSearch] = useDebouncedValue(search, SEARCH_PAUSE_MS);
  const found = useFieldValues({
    data,
    targets: isListed ? [] : filter.targets,
    search: settledSearch || undefined,
    limit: ROW_LIMIT,
  });
  const needle = search.toLowerCase();
  const matchesSearch = (value: string) => {
    return value.toLowerCase().includes(needle);
  };
  if (!isListed) {
    // A search that typing has not settled on yet is still to be answered.
    const isLoading = found.isLoading || search !== settledSearch;
    // Until it is, an earlier search's values are narrowed here. An answer is
    // not: the database matches some text that this comparison would not.
    const values = isLoading
      ? found.values.filter(matchesSearch)
      : found.values;
    return { ...found, values, isLoading };
  }
  const matches = filter.options.filter((value) => {
    return value !== "" && matchesSearch(value);
  });
  return {
    values: matches.slice(0, ROW_LIMIT),
    hasMore: matches.length > ROW_LIMIT,
    isLoading: false,
    hasFailed: false,
    retry: found.retry,
  };
}

type ValueList = ReturnType<typeof useFieldValues> & {
  search: string;
  setSearch: (search: string) => void;
  listed: string[];
};

/** A searchable list of the values to choose from, those chosen on top. */
export function useValueList({
  filter,
  data,
  chosen,
}: Readonly<Options & { chosen: readonly string[] }>): ValueList {
  // Those chosen before the list opened stay on top, so no row moves while
  // someone is choosing.
  const [chosenBefore] = useState(chosen);
  const [search, setSearch] = useState("");
  const offered = useOfferedValues({ filter, data, search });
  const needle = search.toLowerCase();
  const pinned = chosenBefore.filter((value) => {
    return value.toLowerCase().includes(needle);
  });
  return {
    ...offered,
    search,
    setSearch,
    listed: [...new Set([...pinned, ...offered.values])].filter(Boolean),
  };
}
