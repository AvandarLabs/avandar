import { isPlainObject } from "@avandar/utils";
import { collectDataVizNodes } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Analyzed SQL query metadata for a single dashboard chart tile. */
export type AnalyzedDashboardChart = {
  blockId: string;
  name: string | undefined;
  rawSql: string;
  analysis:
    | { status: "ok"; datasetIds: readonly Dataset.Id[] }
    | { status: "error"; reason: string; error: Error };
};

function _analyzeChartSql(rawSql: string): AnalyzedDashboardChart["analysis"] {
  const result = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql);
  if (result.kind === "read") {
    const datasetIds = Array.from(
      new Set(
        result.relations.flatMap((relation) => {
          return relation.kind === "dataset"
            ? [relation.id.toLowerCase() as Dataset.Id]
            : [];
        }),
      ),
    );
    return { status: "ok", datasetIds };
  }
  const reason = result.kind === "mutating" ? "mutating SQL" : result.reason;
  return {
    status: "error",
    reason,
    error: new Error(`Cannot safely analyze DuckDB SQL: ${reason}`),
  };
}

/** Analyzes chart queries for dataset extraction and publication previews. */
export function analyzeDashboardCharts(
  config: unknown,
): AnalyzedDashboardChart[] {
  const nodes = collectDataVizNodes(config);
  const usedIds = new Set(
    nodes.flatMap(({ props }) => {
      const id = props["id"];
      return typeof id === "string" && id.trim() ? [id] : [];
    }),
  );
  let index = 0;
  return nodes.flatMap(({ props }): AnalyzedDashboardChart[] => {
    const query = props["nlQuery"];
    if (
      !isPlainObject(query) ||
      typeof query["rawSql"] !== "string" ||
      !query["rawSql"].trim()
    ) {
      return [];
    }
    const id = props["id"];
    let blockId = typeof id === "string" && id.trim() ? id : "";
    if (!blockId) {
      do {
        blockId = `unnamed-chart-${index++}`;
      } while (usedIds.has(blockId));
      usedIds.add(blockId);
    }
    const rawSql = query["rawSql"].trim();
    const prompt = query["prompt"];
    const name =
      typeof prompt === "string" && prompt.trim() ? prompt : undefined;
    return [{ blockId, name, rawSql, analysis: _analyzeChartSql(rawSql) }];
  });
}
