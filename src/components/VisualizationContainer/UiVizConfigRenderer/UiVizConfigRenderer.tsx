import { Box } from "@mantine/core";
import { match } from "ts-pattern";
import { VizConfigSchemas } from "$/models/vizs/UiVizConfig/VizConfigSchemas";
import { IncompleteChartEmptyState } from "@/components/VisualizationContainer/IncompleteChartEmptyState/IncompleteChartEmptyState";
import css from "@/components/VisualizationContainer/UiVizConfigRenderer/UiVizConfigRenderer.module.css";
import { useDataGridPeriodFormatters } from "@/components/VisualizationContainer/useDataGridPeriodFormatters/useDataGridPeriodFormatters";
import { useVizDataLimit } from "@/components/VisualizationContainer/useVizDataLimit/useVizDataLimit";
import { AreaChart } from "@/lib/ui/viz/AreaChart";
import { BarChart } from "@/lib/ui/viz/BarChart/BarChart";
import { BubbleChart } from "@/lib/ui/viz/BubbleChart";
import { DataGrid } from "@/lib/ui/viz/DataGrid";
import { FunnelChart } from "@/lib/ui/viz/FunnelChart";
import { LineChart } from "@/lib/ui/viz/LineChart/LineChart";
import { PieChart } from "@/lib/ui/viz/PieChart";
import { RadarChart } from "@/lib/ui/viz/RadarChart/RadarChart";
import { ScatterChart } from "@/lib/ui/viz/ScatterChart/ScatterChart";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { BuiltInUiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { DataGridPeriodFormatters } from "@/lib/ui/viz/makeDataGridColumnDefs/makeDataGridColumnDefs";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = Readonly<{
  uiVizConfig: BuiltInUiVizConfig;
  data: UnknownDataFrame;
  dateColumns: ReadonlySet<string>;
  /** Column names the table view lists, in order. */
  columnNames: readonly string[];

  /** The period of each per-period column the table view lists, by name. */
  bucketGrains?: Readonly<Record<string, ConceptAttribute.BucketGrain>>;

  /**
   * Opens the settings the chart is configured in. Given it, a chart that
   * cannot be drawn yet offers a button that calls it. Leave it out where the
   * chart has no settings of its own on screen.
   */
  onOpenVizSettings?: () => void;
  /** Fits dashboard table height to displayed rows up to 420px. */
  fitDashboardRows?: boolean;
}>;

/** What each chart branch reads: its own config plus the shared inputs. */
type ChartRenderOptions<VType extends BuiltInUiVizConfig["vizType"]> =
  Readonly<{
    config: Extract<BuiltInUiVizConfig, { vizType: VType }>;
    limitedData: UnknownDataFrame;
    dateColumns: ReadonlySet<string>;
    onOpenVizSettings: (() => void) | undefined;
  }>;

type RenderDataGridOptions = {
  columnNames: readonly string[];
  limitedData: UnknownDataFrame;
  dateColumns: ReadonlySet<string>;
  bucketGrains?: Readonly<Record<string, ConceptAttribute.BucketGrain>>;
  periodFormatters: DataGridPeriodFormatters;
  fitDashboardRows?: boolean;
};

function _renderDataGrid(
  options: Readonly<RenderDataGridOptions>,
): JSX.Element {
  return (
    <Box h={options.fitDashboardRows ? undefined : "100%"} w="100%" mih={0}>
      <DataGrid
        columnNames={options.columnNames}
        data={options.limitedData}
        dateColumns={options.dateColumns}
        dateFormat="YYYY-MM-DD HH:mm:ss Z"
        bucketGrains={options.bucketGrains}
        periodFormatters={options.periodFormatters}
        height={options.fitDashboardRows ? undefined : "100%"}
        fitDashboardRows={options.fitDashboardRows}
      />
    </Box>
  );
}

function _renderBarChart(options: ChartRenderOptions<"bar">): JSX.Element {
  const { config, limitedData, dateColumns } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.XYSeriesConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <BarChart
          data={limitedData}
          height="100%"
          dateColumns={dateColumns}
          xAxisKey={validConfig.xAxisKey}
          series={config.series}
          layout={config.layout}
          barGap={config.barGap}
          withLegend={config.withLegend}
          chartStyle={config.chartStyle}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

function _renderLineChart(options: ChartRenderOptions<"line">): JSX.Element {
  const { config, limitedData, dateColumns } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.XYSeriesConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <LineChart
          data={limitedData}
          height="100%"
          dateColumns={dateColumns}
          xAxisKey={validConfig.xAxisKey}
          series={config.series}
          withLegend={config.withLegend}
          chartStyle={config.chartStyle}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

function _renderAreaChart(options: ChartRenderOptions<"area">): JSX.Element {
  const { config, limitedData, dateColumns } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.XYSeriesConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <AreaChart
          data={limitedData}
          height="100%"
          dateColumns={dateColumns}
          xAxisKey={validConfig.xAxisKey}
          series={config.series}
          layout={config.layout}
          withLegend={config.withLegend}
          chartStyle={config.chartStyle}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

function _renderScatterChart(
  options: ChartRenderOptions<"scatter">,
): JSX.Element {
  const { config, limitedData } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.ScatterPlotConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <ScatterChart
          data={limitedData}
          height="100%"
          series={validConfig.series}
          chartStyle={config.chartStyle}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

function _renderPieChart(options: ChartRenderOptions<"pie">): JSX.Element {
  const { config, limitedData } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.PieChartConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <PieChart
          data={limitedData}
          nameKey={validConfig.nameKey}
          valueKey={validConfig.valueKey}
          isDonut={config.isDonut}
          withLabels={config.withLabels}
          labelsType={config.labelsType}
          seriesColors={config.seriesColors}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

function _renderFunnelChart(
  options: ChartRenderOptions<"funnel">,
): JSX.Element {
  const { config, limitedData } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.FunnelChartConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <FunnelChart
          data={limitedData}
          nameKey={validConfig.nameKey}
          valueKey={validConfig.valueKey}
          seriesColors={config.seriesColors}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

function _renderRadarChart(options: ChartRenderOptions<"radar">): JSX.Element {
  const { config, limitedData } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.RadarChartConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <RadarChart
          data={limitedData}
          nameKey={validConfig.nameKey}
          series={config.series}
          withLegend={config.withLegend}
          chartStyle={config.chartStyle}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

function _renderBubbleChart(
  options: ChartRenderOptions<"bubble">,
): JSX.Element {
  const { config, limitedData } = options;
  const {
    success,
    data: validConfig,
    error,
  } = VizConfigSchemas.BubbleChartConfigSchema.safeParse(config);
  if (success) {
    return (
      <Box className={css.chartWrapper}>
        <BubbleChart
          data={limitedData}
          height="100%"
          series={validConfig.series}
          chartStyle={config.chartStyle}
        />
      </Box>
    );
  }
  return (
    <IncompleteChartEmptyState
      vizType={config.vizType}
      issues={error.issues}
      onOpenVizSettings={options.onOpenVizSettings}
    />
  );
}

/**
 * Draws a chart or table from a `UiVizConfig`, a config whose columns are
 * already `QueryResult` column names. It caps the rows at the chart type's
 * render limit and checks the config's required slots before drawing, so a
 * chart missing an axis or series shows how to finish it instead.
 *
 * Use it wherever the column names are known without column IDs, for
 * example a chart built from rows a plugin transform produced.
 */
export function UiVizConfigRenderer(props: Props): JSX.Element {
  const limitedData = useVizDataLimit(props.uiVizConfig.vizType, props.data);
  const periodFormatters = useDataGridPeriodFormatters();
  const shared = {
    limitedData,
    dateColumns: props.dateColumns,
    onOpenVizSettings: props.onOpenVizSettings,
  };
  return match(props.uiVizConfig)
    .with({ vizType: "table" }, () => {
      return _renderDataGrid({
        columnNames: props.columnNames,
        limitedData,
        dateColumns: props.dateColumns,
        bucketGrains: props.bucketGrains,
        periodFormatters,
        fitDashboardRows: props.fitDashboardRows,
      });
    })
    .with({ vizType: "bar" }, (config) => {
      return _renderBarChart({ ...shared, config });
    })
    .with({ vizType: "line" }, (config) => {
      return _renderLineChart({ ...shared, config });
    })
    .with({ vizType: "area" }, (config) => {
      return _renderAreaChart({ ...shared, config });
    })
    .with({ vizType: "scatter" }, (config) => {
      return _renderScatterChart({ ...shared, config });
    })
    .with({ vizType: "pie" }, (config) => {
      return _renderPieChart({ ...shared, config });
    })
    .with({ vizType: "funnel" }, (config) => {
      return _renderFunnelChart({ ...shared, config });
    })
    .with({ vizType: "radar" }, (config) => {
      return _renderRadarChart({ ...shared, config });
    })
    .with({ vizType: "bubble" }, (config) => {
      return _renderBubbleChart({ ...shared, config });
    })
    .exhaustive();
}
