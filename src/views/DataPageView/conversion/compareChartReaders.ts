import { isPlainObject } from "@avandar/utils";
import { analyzeDataPageCharts } from "@/clients/dataPages/analyzeDataPageCharts/analyzeDataPageCharts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataVizNode } from "@/clients/dataPages/findDataPageTile/findDataPageTile";

type ChartMapping = { oldId: string; id: string | undefined };

function _analyzeConvertedChart(chart: Readonly<DataPageDocument.GadgetBlock>) {
  return analyzeDataPageCharts({
    type: "DataViz",
    props: {
      id: chart.id,
      nlQuery: {
        rawSql:
          isPlainObject(chart.settings) && isPlainObject(chart.settings.query)
            ? chart.settings.query.sql
            : undefined,
      },
    },
  })[0];
}

type CompareDatasetsOptions = {
  beforeDatasets: readonly string[];
  afterDatasets: readonly string[];
  oldId: string;
  id: string | undefined;
  mismatches: string[];
};

function _compareDatasets({
  beforeDatasets,
  afterDatasets,
  oldId,
  id,
  mismatches,
}: Readonly<CompareDatasetsOptions>): void {
  const before = beforeDatasets;
  const after = afterDatasets;
  before
    .filter((dataset) => {
      return !after.includes(dataset);
    })
    .forEach((dataset) => {
      return mismatches.push(`Missing dataset ${dataset} in chart ${oldId}`);
    });
  after
    .filter((dataset) => {
      return !before.includes(dataset);
    })
    .forEach((dataset) => {
      return mismatches.push(`Unexpected dataset ${dataset} in chart ${id}`);
    });
}

function _reportUnexpectedCharts({
  charts,
  usedCharts,
  mismatches,
}: Readonly<{
  charts: readonly DataPageDocument.GadgetBlock[];
  usedCharts: ReadonlySet<string | undefined>;
  mismatches: string[];
}>): void {
  charts
    .filter((chart) => {
      return !usedCharts.has(chart.id);
    })
    .forEach((chart) => {
      mismatches.push(`Unexpected chart ${chart.id}`);
      const current = _analyzeConvertedChart(chart);
      if (!current) {
        mismatches.push(
          `Converted chart ${chart.id} query was not compared: no readable query`,
        );
      } else if (current.analysis.status === "error") {
        mismatches.push(
          `Converted chart ${chart.id} query was not compared: ${current.analysis.reason}`,
        );
      } else {
        current.analysis.datasetIds.forEach((dataset) => {
          return mismatches.push(
            `Unexpected dataset ${dataset} in chart ${chart.id}`,
          );
        });
      }
    });
}

type ReportQueryProblemsOptions = {
  old: ReturnType<typeof _analyzeConvertedChart> | undefined;
  current: ReturnType<typeof _analyzeConvertedChart> | undefined;
  oldId: string;
  block: DataPageDocument.GadgetBlock | undefined;
  mismatches: string[];
};

function _reportQueryProblems({
  old,
  current,
  oldId,
  block,
  mismatches,
}: Readonly<ReportQueryProblemsOptions>): void {
  if (!old) {
    mismatches.push(`Chart ${oldId} query was not compared: no readable query`);
  } else if (old.analysis.status === "error") {
    mismatches.push(
      `Chart ${oldId} query was not compared: ${old.analysis.reason}`,
    );
  }
  if (block && !current) {
    mismatches.push(
      `Converted chart ${block.id} query was not compared: no readable query`,
    );
  } else if (current?.analysis.status === "error") {
    mismatches.push(
      `Converted chart ${block?.id} query was not compared: ${current.analysis.reason}`,
    );
  }
}

type CompareChartOptions = {
  mapping: ChartMapping;
  source: DataVizNode | undefined;
  upgraded: DataVizNode | undefined;
  charts: readonly DataPageDocument.GadgetBlock[];
  emptiedChartIds: ReadonlySet<string>;
  suppressed: ReadonlySet<object>;
  mismatches: string[];
};

function _compareChart(options: Readonly<CompareChartOptions>): void {
  const {
    mapping: { oldId, id },
    source,
    upgraded,
    charts,
    emptiedChartIds,
    suppressed,
    mismatches,
  } = options;
  if (!source || suppressed.has(source.props)) {
    return;
  }
  const old = analyzeDataPageCharts(upgraded ?? source)[0];
  const block = charts.find((chart) => {
    return chart.id === id;
  });
  const current = block && _analyzeConvertedChart(block);
  if (block && !current && (!old || emptiedChartIds.has(block.id))) {
    return;
  }
  if (!block) {
    mismatches.push(`Missing chart ${oldId}`);
  }
  _reportQueryProblems({ old, current, oldId, block, mismatches });
  if (
    old?.analysis.status !== "ok" ||
    (block && current?.analysis.status !== "ok")
  ) {
    return;
  }
  _compareDatasets({
    beforeDatasets: old.analysis.datasetIds,
    afterDatasets:
      current?.analysis.status === "ok" ? current.analysis.datasetIds : [],
    oldId,
    id,
    mismatches,
  });
}

type CompareChartReadersOptions = {
  mappings: readonly ChartMapping[];
  oldNodes: readonly DataVizNode[];
  upgradedNodes: readonly DataVizNode[];
  charts: readonly DataPageDocument.GadgetBlock[];
  emptiedChartIds: ReadonlySet<string>;
  suppressed: ReadonlySet<object>;
};

/** Compares converted chart queries and sources to legacy results. */
export function compareChartReaders({
  mappings,
  oldNodes,
  upgradedNodes,
  charts,
  emptiedChartIds,
  suppressed,
}: Readonly<CompareChartReadersOptions>): string[] {
  const usedCharts = new Set(
    mappings.map(({ id }) => {
      return id;
    }),
  );
  const mismatches: string[] = [];
  mappings.forEach((mapping, index) => {
    _compareChart({
      mapping,
      source: oldNodes[index],
      upgraded: upgradedNodes[index],
      charts,
      emptiedChartIds,
      suppressed,
      mismatches,
    });
  });
  _reportUnexpectedCharts({ charts, usedCharts, mismatches });
  return mismatches;
}
