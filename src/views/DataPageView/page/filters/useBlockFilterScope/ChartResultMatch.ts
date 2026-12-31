import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { Logger } from "@/utils/Logger";
import { bindChartColumns } from "@/views/DataPageView/gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Json } from "$/types/database.types";
import type { GadgetLoad } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

function _isNeeded(opened: OpenedGadgetDescriptor | undefined): boolean {
  return (
    opened?.kind === "chart" &&
    opened.loadRequest.type === "rows" &&
    !GadgetSql.canFilterSourceRows(opened.loadRequest.sql)
  );
}

function _getRows(load: GadgetLoad | undefined): QueryResult.T | undefined {
  return (load?.status === "ready" || load?.status === "paused") &&
    load.result?.type === "rows"
    ? load.result.rows
    : undefined;
}

function _match({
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
      /* oxlint-disable-next-line avandar/no-double-assertion --
         TypeScript cannot prove that the typed viz config and column registry
         are Json. */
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

/**
 * Tells what a chart whose SQL cannot be read can follow, by the columns of its
 * result without filters. For example to narrow such a chart, or to count the
 * blocks that a filter did not change.
 */
export const ChartResultMatch = {
  /** Whether only the chart's result can tell which fields it has. */
  isNeeded: _isNeeded,

  /** The rows a load holds, if it holds any. */
  getRows: _getRows,

  /**
   * A copy of the chart whose stored columns are those of its result, or the
   * chart as it is when its saved drawing is too incomplete to match.
   */
  match: _match,
};
