/**
 * How a chart whose SQL cannot be read is told what it can follow: by the
 * columns of its result without filters.
 */
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { bindChartColumns } from "@/views/DataPageView/gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { Logger } from "@/utils/Logger";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Json } from "$/types/database.types";
import type { GadgetLoad } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

/** A chart whose SQL cannot be read is matched to what it returns. */
export function needsResultColumns(
  opened: OpenedGadgetDescriptor | undefined,
): boolean {
  return (
    opened?.kind === "chart" &&
    opened.loadRequest.type === "rows" &&
    !GadgetSql.canFilterSourceRows(opened.loadRequest.sql)
  );
}

/** The rows a load holds, if it holds any. */
export function getRowsResult(
  load: GadgetLoad | undefined,
): QueryResult.T | undefined {
  return (
      (load?.status === "ready" || load?.status === "paused") &&
        load.result?.type === "rows"
    ) ?
      load.result.rows
    : undefined;
}

/**
 * A copy of a chart whose stored columns are those of its current result, or
 * the chart as it is when its saved drawing is too incomplete to match.
 */
export function matchBlockToResult({
  block,
  result,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  result: QueryResult.T;
}>): DataPageDocument.GadgetBlock {
  const settings = block.settings as ChartGadgetSettings;
  try {
    const bound = bindChartColumns({
      blockId: block.id,
      settings,
      columns: result.columns,
    });
    return {
      ...block,
      settings: {
        ...settings,
        columns: {
          keyedBy: "columnId",
          vizConfig: bound.vizConfig,
          registry: bound.registry,
        },
      } as unknown as Json,
    };
  } catch (error) {
    Logger.error(error, { devMsg: "Matching a chart to its result failed" });
    return block;
  }
}
