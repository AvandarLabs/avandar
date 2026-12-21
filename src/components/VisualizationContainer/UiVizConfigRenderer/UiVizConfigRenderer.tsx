import { Box } from "@mantine/core";
import { match } from "ts-pattern";
import { IncompleteChartEmptyState } from "@/components/VisualizationContainer/UiVizConfigRenderer/IncompleteChartEmptyState/IncompleteChartEmptyState";
import css from "@/components/VisualizationContainer/UiVizConfigRenderer/UiVizConfigRenderer.module.css";
import { useVizConfigSchemas } from "@/components/VisualizationContainer/UiVizConfigRenderer/useVizConfigSchemas";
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
   * Opens the host's chart settings panel from an incomplete-chart empty
   * state. Omitted on surfaces without an interactive chart settings drawer.
   */
  onOpenVizSettings?: () => void;
}>;

/** What each chart branch reads: its own config plus the shared inputs. */
type ChartRenderOptions<VType extends BuiltInUiVizConfig["vizType"]> =
  Readonly<{
    config: Extract<BuiltInUiVizConfig, { vizType: VType }>;
    schemas: ReturnType<typeof useVizConfigSchemas>;
    limitedData: UnknownDataFrame;
    dateColumns: ReadonlySet<string>;
    onOpenVizSettings?: () => void;
  }>;

type RenderDataGridOptions = {
  columnNames: readonly string[];
  limitedData: UnknownDataFrame;
  dateColumns: ReadonlySet<string>;
  bucketGrains?: Readonly<Record<string, ConceptAttribute.BucketGrain>>;
  periodFormatters: DataGridPeriodFormatters;
};

function _renderDataGrid(
  options: Readonly<RenderDataGridOptions>,
): JSX.Element {
  return (
    <Box h="100%" w="100%" mih={0}>
      <DataGrid
        columnNames={options.columnNames}
        data={options.limitedData}
        dateColumns={options.dateColumns}
        dateFormat="YYYY-MM-DD HH:mm:ss Z"
        bucketGrains={options.bucketGrains}
        periodFormatters={options.periodFormatters}
        height="100%"
      />
    </Box>
  );
}

function _renderBarChart(options: ChartRenderOptions<"bar">): JSX.Element {
  const { config, schemas, limitedData, dateColumns, onOpenVizSettings } =
    options;
  const { success, data: validConfig } =
    schemas.XYSeriesConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

function _renderLineChart(options: ChartRenderOptions<"line">): JSX.Element {
  const { config, schemas, limitedData, dateColumns, onOpenVizSettings } =
    options;
  const { success, data: validConfig } =
    schemas.XYSeriesConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

function _renderAreaChart(options: ChartRenderOptions<"area">): JSX.Element {
  const { config, schemas, limitedData, dateColumns, onOpenVizSettings } =
    options;
  const { success, data: validConfig } =
    schemas.XYSeriesConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

function _renderScatterChart(
  options: ChartRenderOptions<"scatter">,
): JSX.Element {
  const { config, schemas, limitedData, onOpenVizSettings } = options;
  const { success, data: validConfig } =
    schemas.ScatterPlotConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

function _renderPieChart(options: ChartRenderOptions<"pie">): JSX.Element {
  const { config, schemas, limitedData, onOpenVizSettings } = options;
  const { success, data: validConfig } =
    schemas.PieChartConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

function _renderFunnelChart(
  options: ChartRenderOptions<"funnel">,
): JSX.Element {
  const { config, schemas, limitedData, onOpenVizSettings } = options;
  const { success, data: validConfig } =
    schemas.FunnelChartConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

function _renderRadarChart(options: ChartRenderOptions<"radar">): JSX.Element {
  const { config, schemas, limitedData, onOpenVizSettings } = options;
  const { success, data: validConfig } =
    schemas.RadarChartConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

function _renderBubbleChart(
  options: ChartRenderOptions<"bubble">,
): JSX.Element {
  const { config, schemas, limitedData, onOpenVizSettings } = options;
  const { success, data: validConfig } =
    schemas.BubbleChartConfigSchema.safeParse(config);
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
      config={config}
      onOpenVizSettings={onOpenVizSettings}
    />
  );
}

type RenderChartOptions = Readonly<{
  uiVizConfig: Exclude<BuiltInUiVizConfig, { vizType: "table" }>;
  schemas: ReturnType<typeof useVizConfigSchemas>;
  limitedData: UnknownDataFrame;
  dateColumns: ReadonlySet<string>;
  onOpenVizSettings?: () => void;
}>;

function _renderChart(options: RenderChartOptions): JSX.Element {
  const { uiVizConfig, ...shared } = options;
  return match(uiVizConfig)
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

/**
 * Draws a chart or table from a `UiVizConfig`, a config whose columns are
 * already `QueryResult` column names. It caps the rows at the chart type's
 * render limit and checks the config's required slots before drawing, showing
 * a friendly empty state when required columns are missing.
 *
 * Use it wherever the column names are known without column IDs, for
 * example a chart built from rows a plugin transform produced.
 */
export function UiVizConfigRenderer(props: Props): JSX.Element {
  const schemas = useVizConfigSchemas();
  const limitedData = useVizDataLimit(props.uiVizConfig.vizType, props.data);
  const periodFormatters = useDataGridPeriodFormatters();
  if (props.uiVizConfig.vizType === "table") {
    return _renderDataGrid({
      columnNames: props.columnNames,
      limitedData,
      dateColumns: props.dateColumns,
      bucketGrains: props.bucketGrains,
      periodFormatters,
    });
  }
  return _renderChart({
    uiVizConfig: props.uiVizConfig,
    schemas,
    limitedData,
    dateColumns: props.dateColumns,
    onOpenVizSettings: props.onOpenVizSettings,
  });
}
