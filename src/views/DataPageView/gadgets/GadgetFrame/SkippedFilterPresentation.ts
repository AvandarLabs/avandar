import { prop } from "@avandar/utils";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";

type Skipped = BlockFilterScope["skipped"][number];

/** Data of the block that has a field of a filter's name, not yet filtered. */
export type UnlinkedData = {
  datasetId: string;
  name: string;
  columnNames: string[];
};

/** Filters that one line says were skipped, all for the same reason. */
export type SkippedFilterLineData = {
  skipped: readonly Skipped[];
  unlinked?: UnlinkedData;
};

function _findUnlinkedData({
  filter,
  datasetIds,
  datasets,
}: Readonly<{
  filter: DataPageDocument.Filter;
  datasetIds: readonly string[];
  datasets: ReturnType<typeof useSetupDatasets>;
}>): UnlinkedData | undefined {
  const names = filter.targets.flatMap((target) => {
    return "datasetId" in target ? [target.columnName.toLowerCase()] : [];
  });
  const found = datasets.find(({ id, columns }) => {
    return (
      datasetIds.includes(id) &&
      columns.some((column) => {
        return names.includes(column.name.toLowerCase());
      })
    );
  });
  return (
    found && {
      datasetId: found.id,
      name: found.name,
      columnNames: found.columns
        .filter(({ detectedDataType }) => {
          return detectedDataType !== "LIST";
        })
        .map(prop("name")),
    }
  );
}

function _fromSkippedFilters({
  skipped,
  isAuthor,
  getUnlinked,
}: Readonly<{
  skipped: readonly Skipped[];
  isAuthor: boolean;
  getUnlinked: (filterId: string) => UnlinkedData | undefined;
}>): SkippedFilterLineData[] {
  if (!isAuthor) {
    return [
      skipped.filter(({ reason }) => {
        return reason !== "own_filter";
      }),
      skipped.filter(({ reason }) => {
        return reason === "own_filter";
      }),
    ]
      .filter((group) => {
        return group.length > 0;
      })
      .map((group) => {
        return { skipped: group };
      });
  }
  const lines = skipped.map((filter) => {
    return {
      skipped: [filter],
      unlinked:
        filter.reason === "not_linked"
          ? getUnlinked(filter.filterId)
          : undefined,
    };
  });
  const isShared = lines.every((line) => {
    return (
      line.skipped[0]!.reason === skipped[0]!.reason &&
      line.unlinked?.datasetId === lines[0]!.unlinked?.datasetId
    );
  });
  return isShared && lines.length > 0
    ? [{ skipped, unlinked: lines[0]!.unlinked }]
    : lines;
}

/** Describes the filters a gadget skipped and the data that can be linked. */
export const SkippedFilterPresentation = {
  /** Finds a matching field that the author can link to the filter. */
  findUnlinkedData: _findUnlinkedData,

  /** Groups skipped filters into the lines shown under the gadget. */
  fromSkippedFilters: _fromSkippedFilters,
};
