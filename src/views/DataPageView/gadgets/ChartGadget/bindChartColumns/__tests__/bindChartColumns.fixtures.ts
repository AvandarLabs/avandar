import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { emptyChartSettings } from "../../chartQuestionHelpers/chartQuestionHelpers";
import { bindChartColumns } from "../bindChartColumns";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

/** Starting category and measure shared by the binding examples. */
export const columns: QueryResult.Column[] = [
  { name: "county", dataType: "varchar" },
  { name: "cases", dataType: "bigint" },
];

/** Executed columns shared by the column-disposition examples. */
export const dispositionColumns: QueryResult.Column[] = [
  ...columns,
  { name: "deaths", dataType: "bigint" },
  { name: "population", dataType: "bigint" },
];
/** Aggregate query supplying the saved column identities. */
export const dispositionSql =
  "SELECT county, sum(cases) AS cases, sum(deaths) AS deaths, sum(population) AS population FROM a GROUP BY 1";

/** Saves a binder result for a subsequent edit or reload in the tests. */
export function saveBoundDrawing({
  bound,
  query,
}: {
  bound: ReturnType<typeof bindChartColumns>;
  query: string;
}): ChartGadgetSettings {
  return {
    query: { sql: query },
    columns: {
      keyedBy: "columnId",
      vizConfig: bound.vizConfig,
      registry: { ...bound.registry, columns: [...bound.registry.columns] },
    },
  };
}

/** Builds a saved drawing with a styled series for binding tests. */
export function makeSavedDrawing(
  vizType: AvaVizConfig.BuiltInType,
): ChartGadgetSettings {
  const first = bindChartColumns({
    blockId: "b",
    settings: {
      ...emptyChartSettings,
      query: { sql: dispositionSql },
      columns: {
        ...emptyChartSettings.columns,
        vizConfig: AvaVizConfigs.makeEmptyConfig(vizType),
      },
    } as ChartGadgetSettings,
    columns: dispositionColumns,
  });
  if ("series" in first.vizConfig) {
    first.vizConfig = createPartialDoubleForTest<AvaVizConfig.T>({
      ...first.vizConfig,
      series: [
        {
          ...first.vizConfig.series[0],
          label: "Chosen measure",
          color: "#123456",
        },
      ],
    });
  }
  return saveBoundDrawing({ bound: first, query: dispositionSql });
}

/** Runs a confirmed SQL edit against the supplied executed schema. */
export function editDrawing({
  settings,
  resultColumns,
  query = dispositionSql.replaceAll("sum", "avg"),
}: {
  settings: ChartGadgetSettings;
  resultColumns: QueryResult.Column[];
  query?: string;
}): ReturnType<typeof bindChartColumns> {
  return bindChartColumns({
    blockId: "b",
    settings: { ...settings, query: { sql: query } },
    columns: resultColumns,
    refitInvalidColumnNames: true,
  });
}
