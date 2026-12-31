import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import { findUnlinkedData } from "./makeSkippedFilterLines";
import { SkippedFilterLines } from "./SkippedFilterLines";
import type { ComponentProps, ReactNode } from "react";

/**
 * The skipped filters of an author's block, reading the workspace's data to
 * name the data that has a field of a filter's name and to filter it too.
 */
export function UnlinkedFilterLines(
  props: Readonly<
    Omit<ComponentProps<typeof SkippedFilterLines>, "getUnlinked">
  >,
): ReactNode {
  const datasets = useSetupDatasets();
  const datasetIds =
    GadgetDescriptors.openBlock(props.block)?.sources.datasetIds ?? [];
  return (
    <SkippedFilterLines
      {...props}
      getUnlinked={(filterId) => {
        const filter = [
          ...props.filters,
          ...(props.block.ownFilters ?? []),
        ].find(({ id }) => {
          return id === filterId;
        });
        return filter && findUnlinkedData({ filter, datasetIds, datasets });
      }}
    />
  );
}
