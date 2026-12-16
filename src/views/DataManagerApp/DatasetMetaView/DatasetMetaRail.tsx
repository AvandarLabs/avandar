import { DatasetSourceRail } from "@/views/DataManagerApp/DatasetMetaView/DatasetSourceRail";
import { DatasetColumnOutline } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/DatasetColumnOutline/DatasetColumnOutline";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetTabId } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaTabs";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  activeTab: DatasetTabId;
  activeColumnName: string | undefined;
  data: DatasetMetaData;
};

/**
 * Switches the trailing rail of `DatasetMetaView` between source provenance on
 * the Metadata tab and the column outline on the Data Summary tab.
 */
export function DatasetMetaRail({
  dataset,
  activeTab,
  activeColumnName,
  data,
}: Readonly<Props>): ReactNode {
  if (activeTab === "dataset-summary") {
    return (
      <DatasetColumnOutline
        columns={data.datasetMeta?.columns ?? []}
        numRows={data.datasetMeta?.rows ?? 0}
        activeColumnName={activeColumnName}
      />
    );
  }
  return (
    <DatasetSourceRail
      dataset={dataset}
      source={data.datasetWithColumnsAndSource.source}
      columnCodes={data.columnCodes.byColumnId}
      linkedDatasets={data.linkedDatasets}
    />
  );
}
