import { prop } from "@avandar/utils";
import { useMemo } from "react";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { IncompleteChartEmptyState } from "@/components/VisualizationContainer/IncompleteChartEmptyState/IncompleteChartEmptyState";
import { UiVizConfigRenderer } from "@/components/VisualizationContainer/UiVizConfigRenderer/UiVizConfigRenderer";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = {
  columns: readonly QueryResult.ColumnWithId[];
  /**
   * Every `QueryResult` column the query returned, including any that could
   * not be given a column ID. The table view lists these, so it shows every
   * column even when `columns` leaves some out. Defaults to `columns`.
   */
  rawColumns?: readonly QueryResult.Column[];

  /** The names of the query result columns that are dates. */
  dateColumns: ReadonlySet<string>;
  data: UnknownDataFrame;

  /** The built-in chart or table config that drives what is rendered. */
  vizConfig: AvaVizConfig.BuiltIn;

  /**
   * Opens the settings the chart is configured in, for a built-in chart that
   * cannot be drawn yet to offer as a button. Leave it out where the chart
   * has no settings of its own on screen.
   */
  onOpenVizSettings?: () => void;
  /** Fits dashboard table height to displayed rows up to 420px. */
  fitDashboardRows?: boolean;
};

/**
 * Renders a built-in chart or table from an `AvaVizConfig`: it replaces each
 * column ID with that column's current `QueryResult` column name, then draws
 * the result with `UiVizConfigRenderer`.
 */
export function BuiltInVizContainer({
  columns,
  rawColumns = columns,
  data,
  dateColumns,
  vizConfig,
  onOpenVizSettings,
  fitDashboardRows,
}: Props): JSX.Element {
  // The period of each per-period column the query builder knew about.
  const bucketGrains = useMemo(() => {
    return Object.fromEntries(
      columns.flatMap((column) => {
        return column.bucketGrain ? [[column.name, column.bucketGrain]] : [];
      }),
    );
  }, [columns]);

  const uiVizConfigConversion = AvaVizConfigs.toUiVizConfig({
    config: vizConfig,
    columns: columns,
  });
  // A restored comparison can still pass renderer validation after the
  // conversion omits a missing series. Offer repair in the explorer.
  if (
    onOpenVizSettings &&
    vizConfig.vizType !== "table" &&
    uiVizConfigConversion.issues.length > 0
  ) {
    return (
      <IncompleteChartEmptyState
        vizType={vizConfig.vizType}
        onOpenVizSettings={onOpenVizSettings}
      />
    );
  }
  return (
    <UiVizConfigRenderer
      uiVizConfig={uiVizConfigConversion.config}
      data={data}
      dateColumns={dateColumns}
      columnNames={rawColumns.map(prop("name"))}
      bucketGrains={bucketGrains}
      onOpenVizSettings={onOpenVizSettings}
      fitDashboardRows={fitDashboardRows}
    />
  );
}
