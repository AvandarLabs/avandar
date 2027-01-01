import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import { SkippedFilterLines } from "./SkippedFilterLines";
import { SkippedFilterPresentation } from "./SkippedFilterPresentation";
import type { ComponentProps, ReactNode } from "react";

/**
 * The skipped filters of an author's block, reading the workspace's data to
 * name the data that has a field of a filter's name and to filter it too.
 */
export function UnlinkedFilterLines({
  block,
  filters,
  ...lineProps
}: Readonly<
  Omit<ComponentProps<typeof SkippedFilterLines>, "getUnlinked">
>): ReactNode {
  const datasets = useSetupDatasets();
  const datasetIds =
    GadgetDescriptors.openBlock(block)?.sources.datasetIds ?? [];
  return (
    <SkippedFilterLines
      {...lineProps}
      block={block}
      filters={filters}
      getUnlinked={(filterId) => {
        const filter = [...filters, ...(block.ownFilters ?? [])].find(
          ({ id }) => {
            return id === filterId;
          },
        );
        return (
          filter &&
          SkippedFilterPresentation.findUnlinkedData({
            filter,
            datasetIds,
            datasets,
          })
        );
      }}
    />
  );
}
