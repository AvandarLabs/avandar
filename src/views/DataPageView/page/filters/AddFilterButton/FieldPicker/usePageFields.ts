import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import type { FilterableField } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";

/** The fields of the page's data, and the name of each dataset they are in. */
export function usePageFields(sources: GadgetSources): {
  fields: FilterableField[];
  names: Map<string, string>;
} {
  const datasets = useSetupDatasets();
  const used = datasets.filter(({ id }) => {
    return sources.datasetIds.includes(id);
  });
  const fields = DataPageFilters.getFilterableFields({
    datasets: used.map(({ id, columns }) => {
      return {
        datasetId: id,
        uses: sources.datasetIds.filter((datasetId) => {
          return datasetId === id;
        }).length,
        // A list holds several values in one cell, which no filter reads.
        columns: columns.filter(({ detectedDataType }) => {
          return detectedDataType !== "LIST";
        }),
      };
    }),
  });
  const names = new Map<string, string>(
    used.map(({ id, name }) => {
      return [id, name];
    }),
  );
  return { fields, names };
}
