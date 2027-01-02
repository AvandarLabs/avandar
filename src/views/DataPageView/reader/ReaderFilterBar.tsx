import { hashKey } from "@tanstack/react-query";
import { useMemo } from "react";
import { PAGE_STACKING_LIMIT } from "../layout/PageStacking/PageStacking";
import { FilterBar } from "../page/filters/FilterBar/FilterBar";
import { getPageSources } from "../page/filters/getPageSources/getPageSources";
import { useCountUnfollowed } from "../page/filters/useCountUnfollowed/useCountUnfollowed";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { Reader } from "./ReaderContext";
import type { ReactNode } from "react";

type Props = Pick<Reader, "choices" | "data" | "filters" | "onChoose"> & {
  blocks: readonly DataPageDocument.GadgetBlock[];
  pageWidth: number;
  start: FilterChoices;
  onChoicesChange: (nextChoices: FilterChoices) => void;
};

/** Gives DataPageReader the page filters and a reset to the saved choices. */
export function ReaderFilterBar({
  blocks,
  choices,
  data,
  filters,
  onChoose,
  onChoicesChange,
  pageWidth,
  start,
}: Readonly<Props>): ReactNode {
  const sources = useMemo(() => {
    return getPageSources(blocks);
  }, [blocks]);
  const countUnfollowed = useCountUnfollowed({
    blocks,
    data,
    filters,
    sources,
  });
  const canReset = hashKey([choices]) !== hashKey([start]);
  const isNarrow = pageWidth > 0 && pageWidth < PAGE_STACKING_LIMIT;

  return (
    <FilterBar
      choices={choices}
      data={data}
      filters={filters}
      onChoose={onChoose}
      countUnfollowed={countUnfollowed}
      maxLines={isNarrow ? 2 : undefined}
      reserveReset
      reset={
        canReset
          ? {
              label: "reset",
              onReset: () => {
                onChoicesChange(start);
              },
            }
          : undefined
      }
    />
  );
}
