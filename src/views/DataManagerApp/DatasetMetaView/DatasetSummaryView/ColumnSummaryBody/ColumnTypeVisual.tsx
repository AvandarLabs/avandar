import { DateColumnSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/columnVisuals/DateColumnSummary/DateColumnSummary";
import { NumberColumnSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/columnVisuals/NumberColumnSummary";
import { TextColumnSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/columnVisuals/TextColumnSummary";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";
import type { ReactNode } from "react";

type Props = {
  summary: ColumnSummary;
  totalRows: number;
  dataType: string;
};

/** Dispatches to the type-specific column visual inside `ColumnSummaryBody`. */
export function ColumnTypeVisual({
  summary,
  totalRows,
  dataType,
}: Readonly<Props>): ReactNode {
  if (summary.type === "text") {
    return <TextColumnSummary summary={summary} totalRows={totalRows} />;
  }
  if (summary.type === "number") {
    return (
      <NumberColumnSummary
        summary={summary}
        totalRows={totalRows}
        dataType={dataType}
      />
    );
  }
  if (summary.type === "date") {
    return <DateColumnSummary summary={summary} totalRows={totalRows} />;
  }
  return null;
}
