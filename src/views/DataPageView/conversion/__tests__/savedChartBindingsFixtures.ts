import { assert } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { bindChartColumns } from "../../gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import { makeConfig, UI_BAR } from "./makeAvaPageConfigs";
import { FIELDS, discoverResultColumns } from "./sameNumbersFixtures";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Saves the bar bindings used by the saved chart conversion tests. */
export async function saveBar({
  connection,
  sql,
  axis,
  series,
}: Readonly<{
  connection: DuckDBConnection;
  sql: string;
  axis: string;
  series: string;
}>): Promise<ReturnType<typeof bindChartColumns>> {
  return bindChartColumns({
    blockId: "chart",
    columns: await discoverResultColumns({ connection, sql }),
    settings: {
      query: { sql },
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          ...UI_BAR,
          xAxisKey: axis,
          series: [{ key: series, renderAs: "bar" }],
        },
      },
    },
  });
}

type ConvertedChart = Extract<
  ReturnType<typeof makeConversionResultFromAvaPageConfig>,
  { status: "converted" }
> & {
  block: DataPageDocument.GadgetBlock;
  settings: ChartGadgetSettings;
  registry: Extract<
    ChartGadgetSettings["columns"],
    { keyedBy: "columnId" }
  >["registry"];
};

/** Converts a page and reads its chart's registry for assertions. */
export function convertSavedChart({
  content,
  fields = FIELDS,
}: Readonly<{
  content: Parameters<typeof makeConfig>[0]["content"];
  fields?: SourceFields;
}>): ConvertedChart {
  const config = makeConfig({ version: 5, content });
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  const [block] = DataPageDocument.getGadgetBlocks(result.document);
  assert(block);
  const settings = block.settings as ChartGadgetSettings;
  assert(settings.columns.keyedBy === "columnId");
  return { ...result, block, settings, registry: settings.columns.registry };
}

/** Reads the rebound visualization and its issues for conversion assertions. */
export async function getReboundChartUi({
  connection,
  settings,
}: Readonly<{
  connection: DuckDBConnection;
  settings: ChartGadgetSettings;
}>): Promise<ReturnType<typeof AvaVizConfigs.toUiVizConfig>> {
  const rebound = bindChartColumns({
    blockId: "chart",
    settings,
    columns: await discoverResultColumns({
      connection,
      sql: settings.query.sql,
    }),
  });
  return AvaVizConfigs.toUiVizConfig({
    config: rebound.vizConfig,
    columns: rebound.columns,
  });
}
