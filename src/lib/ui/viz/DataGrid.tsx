import { mantineColorVar, mantineVar } from "@avandar/ui";
import { Box } from "@mantine/core";
import { themeMaterial } from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { useCallback, useMemo, useRef } from "react";
import { DataGridColumnTitle } from "@/lib/ui/viz/DataGridColumnTitle/DataGridColumnTitle";
import { makeDataGridColumnDefs } from "@/lib/ui/viz/makeDataGridColumnDefs/makeDataGridColumnDefs";
import {
  DASHBOARD_TABLE_PAGE_SIZE,
  useDashboardGridHeight,
} from "@/lib/ui/viz/useDashboardGridHeight/useDashboardGridHeight";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { DataGridPeriodFormatters } from "@/lib/ui/viz/makeDataGridColumnDefs/makeDataGridColumnDefs";
import type { FormattableTimezone, UnknownDataFrame } from "@avandar/utils";
import type {
  ColumnResizedEvent,
  ComponentStateChangedEvent,
  DisplayedColumnsChangedEvent,
  FilterChangedEvent,
  FirstDataRenderedEvent,
  GridReadyEvent,
  GridSizeChangedEvent,
  ModelUpdatedEvent,
  PaginationChangedEvent,
  RowDataUpdatedEvent,
} from "ag-grid-community";
import type { Writable } from "type-fest";

type Props = {
  columnNames: readonly string[];
  className?: string;

  /**
   * The `data` is a conventional data frame represented as an array of rows,
   * where each row is an object. Each key in the object is the name of the
   * column.
   */
  data: UnknownDataFrame;
  height?: number | string;
  dateColumns?: ReadonlySet<string>;
  dateFormat?: string;
  timezone?: FormattableTimezone;

  /** The period of each per-period column, by column name. */
  bucketGrains?: Readonly<Record<string, ConceptAttribute.BucketGrain>>;

  /** How to read a per-period cell, together with `bucketGrains`. */
  periodFormatters?: DataGridPeriodFormatters;
  style?: React.CSSProperties;
  onRowDataUpdated?: (params: RowDataUpdatedEvent) => void;
  onGridReady?: (params: GridReadyEvent) => void;
  onGridSizeChanged?: (params: GridSizeChangedEvent) => void;
  pagination?: boolean;
  /** Fits dashboard table height to displayed rows up to 420px. */
  fitDashboardRows?: boolean;
};

const avandarGridTheme = themeMaterial.withParams({
  spacing: 6,
  popupShadow: mantineVar("shadow-md"),
  tooltipBorder: "1px solid black",
  primaryColor: mantineColorVar("primary"),
});

const GRID_CONTAINER_STYLE = { flex: 1, minHeight: 0, width: "100%" } as const;

const DEFAULT_COL_DEF = {
  flex: 1,
  headerComponentParams: { innerHeaderComponent: DataGridColumnTitle },
  minWidth: 120,
} as const;

function useDataGridColumnDefs(
  props: Pick<
    Props,
    | "columnNames"
    | "data"
    | "dateColumns"
    | "dateFormat"
    | "timezone"
    | "bucketGrains"
    | "periodFormatters"
  >,
): ReturnType<typeof makeDataGridColumnDefs> {
  const {
    columnNames,
    data,
    dateColumns,
    dateFormat = "YYYY-MM-DD HH:mm:ss",
    timezone,
    bucketGrains,
    periodFormatters,
  } = props;
  return useMemo(() => {
    return makeDataGridColumnDefs({
      columnNames,
      data,
      dateColumns,
      dateFormat,
      timezone,
      bucketGrains,
      periodFormatters,
    });
  }, [
    columnNames,
    data,
    dateColumns,
    dateFormat,
    timezone,
    bucketGrains,
    periodFormatters,
  ]);
}

function useDataGridCallbacks(options: {
  measure: (api: GridReadyEvent["api"]) => void;
  onGridReady?: (params: GridReadyEvent) => void;
  onGridSizeChanged?: (params: GridSizeChangedEvent) => void;
  onRowDataUpdated?: (params: RowDataUpdatedEvent) => void;
}) {
  const { measure, onGridReady, onGridSizeChanged, onRowDataUpdated } = options;
  const onReady = useCallback(
    (params: GridReadyEvent) => {
      measure(params.api);
      onGridReady?.(params);
    },
    [measure, onGridReady],
  );
  const onSizeChanged = useCallback(
    (params: GridSizeChangedEvent) => {
      measure(params.api);
      onGridSizeChanged?.(params);
    },
    [measure, onGridSizeChanged],
  );
  const onRowsUpdated = useCallback(
    (params: RowDataUpdatedEvent) => {
      measure(params.api);
      onRowDataUpdated?.(params);
    },
    [measure, onRowDataUpdated],
  );
  const onModelEvent = useCallback(
    (
      params:
        | ModelUpdatedEvent
        | FilterChangedEvent
        | PaginationChangedEvent
        | FirstDataRenderedEvent
        | ColumnResizedEvent
        | DisplayedColumnsChangedEvent
        | ComponentStateChangedEvent,
    ) => {
      measure(params.api);
    },
    [measure],
  );
  return { onReady, onSizeChanged, onRowsUpdated, onModelEvent };
}

function _makeGridBoxStyle(options: {
  height: number | string;
  style?: React.CSSProperties;
}): React.CSSProperties {
  return {
    display: "flex",
    height: options.height,
    minHeight: 0,
    width: "100%",
    ...options.style,
  };
}

function _makeDashboardGridEvents(
  modelCallback: ((params: never) => void) | undefined,
) {
  return {
    onFirstDataRendered: modelCallback,
    onColumnResized: modelCallback,
    onDisplayedColumnsChanged: modelCallback,
    onComponentStateChanged: modelCallback,
    onModelUpdated: modelCallback,
    onFilterChanged: modelCallback,
    onPaginationChanged: modelCallback,
  };
}

/**
 * A table of rows. A column title that does not fit ends in an ellipsis,
 * and hovering that title shows the full name, via `DataGridColumnTitle`.
 *
 * Used wherever a result set is shown as a table, such as a dataset
 * preview or the Explorer.
 */
export function DataGrid(props: Props): JSX.Element {
  const { height = 500, pagination = true, fitDashboardRows = false } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const columnDefs = useDataGridColumnDefs(props);
  const gridHeight = useDashboardGridHeight({
    enabled: fitDashboardRows,
    pagination,
    rows: props.data.length,
    containerRef,
  });
  const callbacks = useDataGridCallbacks({
    measure: gridHeight.measure,
    onGridReady: props.onGridReady,
    onGridSizeChanged: props.onGridSizeChanged,
    onRowDataUpdated: props.onRowDataUpdated,
  });
  const dashboardEvents = _makeDashboardGridEvents(
    fitDashboardRows ? callbacks.onModelEvent : undefined,
  );
  const boxStyle = _makeGridBoxStyle({
    height: fitDashboardRows ? gridHeight.height : height,
    style: props.style,
  });
  const suppressPager = fitDashboardRows ? !gridHeight.showPager : undefined;
  return (
    <Box ref={containerRef} className={props.className} style={boxStyle}>
      <AgGridReact
        containerStyle={GRID_CONTAINER_STYLE}
        defaultColDef={DEFAULT_COL_DEF}
        columnDefs={columnDefs}
        theme={avandarGridTheme}
        rowData={props.data as Writable<UnknownDataFrame>}
        pagination={fitDashboardRows ? gridHeight.showPager : pagination}
        paginationPageSize={DASHBOARD_TABLE_PAGE_SIZE}
        paginationPageSizeSelector={fitDashboardRows ? false : undefined}
        suppressPaginationPanel={suppressPager}
        onGridReady={callbacks.onReady}
        onGridPreDestroyed={gridHeight.clearApi}
        onGridSizeChanged={callbacks.onSizeChanged}
        onRowDataUpdated={callbacks.onRowsUpdated}
        {...dashboardEvents}
      />
    </Box>
  );
}
