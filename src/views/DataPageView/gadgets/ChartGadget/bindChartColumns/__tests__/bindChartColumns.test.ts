import { describe, expect, it } from "vitest";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import {
  applyDataQuestion,
  emptyChartSettings,
} from "../../chartQuestionHelpers/chartQuestionHelpers";
import { bindChartColumns } from "../bindChartColumns";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

const columns: QueryResult.Column[] = [
  { name: "county", dataType: "varchar" },
  { name: "cases", dataType: "bigint" },
];
const sql = 'SELECT "county", sum("cases") AS "cases" FROM "a" GROUP BY 1';
const chart = (query: string): ChartGadgetSettings => {
  return {
    query: { sql: query },
    columns: {
      keyedBy: "columnName",
      vizConfig: {
        vizType: "bar",
        layout: "group",
        withLegend: false,
        xAxisKey: "county",
        series: [{ key: "cases", renderAs: "bar" }],
      },
    },
  };
};

function _bindEditedCopy({
  copy,
  saved,
  query,
  config,
}: {
  copy: ReturnType<typeof bindChartColumns>;
  saved: ChartGadgetSettings;
  query: string;
  config: ReturnType<typeof AvaVizConfigs.convertVizConfig>;
}) {
  return bindChartColumns({
    blockId: "copy",
    settings: {
      ...saved,
      query: { sql: `${query} LIMIT 1` },
      columns: {
        ...saved.columns,
        keyedBy: "columnId",
        vizConfig: config,
        registry: {
          ...copy.registry,
          columns: [...copy.registry.columns],
        },
      },
    },
    columns,
  });
}

describe("bindChartColumns", () => {
  it.each([
    ["parsed", sql],
    ["opaque", "SELECT county, sum(cases) AS cases FROM a GROUP BY ALL"],
  ])(
    "keeps a copied %s chart's saved slots under its own block ID",
    (_kind, query) => {
      const first = bindChartColumns({
        blockId: "original",
        settings: chart(query),
        columns,
      });
      (["bar", "pie"] as const).forEach((type) => {
        const config = AvaVizConfigs.convertVizConfig(first.vizConfig, type);
        const saved: ChartGadgetSettings = {
          query: { sql: query },
          columns: {
            keyedBy: "columnId",
            vizConfig: config,
            registry: {
              ...first.registry,
              columns: [...first.registry.columns],
            },
          },
        };
        const copy = bindChartColumns({
          blockId: "copy",
          settings: saved,
          columns,
        });
        expect(
          AvaVizConfigs.toUiVizConfig({
            config: copy.vizConfig,
            columns: copy.columns,
          }),
        ).toEqual(
          AvaVizConfigs.toUiVizConfig({ config, columns: first.columns }),
        );
        expect(copy.registry.scopeKey).toBe("copy");
        expect(first.registry.scopeKey).toBe("original");
        const changedCopy = _bindEditedCopy({ copy, saved, query, config });
        expect(changedCopy.registry.sqlKey).toContain("LIMIT 1");
        expect(first.registry.sqlKey).toBe(query);
      });
    },
  );

  it("keeps the registry object for unchanged SQL", () => {
    const first = bindChartColumns({
      blockId: "b",
      settings: chart(sql),
      columns,
    });
    const saved: ChartGadgetSettings = {
      query: { sql },
      columns: {
        keyedBy: "columnId",
        vizConfig: first.vizConfig,
        registry: { ...first.registry, columns: [...first.registry.columns] },
      },
    };
    const second = bindChartColumns({ blockId: "b", settings: saved, columns });
    expect(second.registry).toBe(
      saved.columns.keyedBy === "columnId" ? saved.columns.registry : undefined,
    );
  });

  it("leaves unresolved IDs intact when SQL was replaced without execution", () => {
    const first = bindChartColumns({
      blockId: "b",
      settings: chart(sql),
      columns,
    });
    const saved: ChartGadgetSettings = {
      query: { sql: sql.replace("sum", "avg") },
      columns: {
        keyedBy: "columnId",
        vizConfig: first.vizConfig,
        registry: { ...first.registry, columns: [...first.registry.columns] },
      },
    };
    const reconciled = bindChartColumns({
      blockId: "b",
      settings: saved,
      columns,
    });
    expect(reconciled.vizConfig).toEqual(first.vizConfig);
    expect(
      AvaVizConfigs.toUiVizConfig({
        config: reconciled.vizConfig,
        columns: reconciled.columns,
      }).issues,
    ).toContainEqual({ reason: "missing", target: "series.0.key" });
  });

  it("passes plugin configs through hydration without changing their slots", () => {
    const first = bindChartColumns({
      blockId: "b",
      settings: chart(sql),
      columns,
    });
    const vizConfig = {
      vizType: "plugin" as const,
      pluginId: "example.plugin",
      pluginVizId: "chart",
      columnSettings: { measure: first.columns[1]!.id, draft: undefined },
      settings: { custom: true },
    };
    const reconciled = bindChartColumns({
      blockId: "b",
      settings: {
        query: { sql },
        columns: {
          keyedBy: "columnId",
          vizConfig,
          registry: { ...first.registry, columns: [...first.registry.columns] },
        },
      },
      columns,
    });
    expect(reconciled.vizConfig).toBe(vizConfig);
  });

  it("uses the remapped question's district registry while old rows are displayed", () => {
    const question = {
      datasetId: "a",
      show: { type: "rows" as const },
      by: { columnName: "county" },
    };
    const initial = applyDataQuestion({
      settings: emptyChartSettings,
      question,
    });
    const oldColumns: QueryResult.Column[] = [
      { name: "county", dataType: "varchar" },
      { name: "rows", dataType: "bigint" },
    ];
    const first = bindChartColumns({
      blockId: "b",
      settings: initial,
      columns: oldColumns,
    });
    const changed = applyDataQuestion({
      settings: {
        ...initial,
        columns: {
          keyedBy: "columnId",
          vizConfig: first.vizConfig,
          registry: { ...first.registry, columns: [...first.registry.columns] },
        },
      },
      question: { ...question, by: { columnName: "district" } },
    });
    const bound = bindChartColumns({
      blockId: "b",
      settings: changed,
      columns: oldColumns,
      columnsAreCurrent: false,
    });
    expect(
      bound.registry.columns.map((column) => {
        return column.name;
      }),
    ).toEqual(["district", "rows"]);
    expect(
      AvaVizConfigs.toUiVizConfig({
        config: bound.vizConfig,
        columns: bound.columns,
      }).config,
    ).toMatchObject({ xAxisKey: "district" });
  });

  it("preserves an unproven registry's SQL stamp when stale rows are displayed", () => {
    const oldSql =
      "SELECT 'obsolete_label' AS obsolete_county, sum(2) AS cases GROUP BY ALL";
    const oldColumns: QueryResult.Column[] = [
      { name: "obsolete_county", dataType: "varchar" },
      columns[1]!,
    ];
    const first = bindChartColumns({
      blockId: "b",
      settings: {
        ...chart(oldSql),
        columns: {
          keyedBy: "columnName",
          vizConfig: {
            vizType: "pie",
            nameKey: "obsolete_county",
            valueKey: "cases",
            isDonut: false,
            withLabels: true,
            labelsType: "value",
          },
        },
      },
      columns: oldColumns,
    });
    const settings: ChartGadgetSettings = {
      query: {
        sql: "SELECT 'current' AS district, sum(2) AS cases GROUP BY ALL",
      },
      columns: {
        keyedBy: "columnId",
        vizConfig: first.vizConfig,
        registry: { ...first.registry, columns: [...first.registry.columns] },
      },
    };
    const bound = bindChartColumns({
      blockId: "b",
      settings,
      columns: oldColumns,
      columnsAreCurrent: false,
    });
    expect(bound.registry.sqlKey).toBe(oldSql);
    expect(bound.vizConfig).toBe(first.vizConfig);
  });

  it("keeps column IDs when a selected expression is renamed", () => {
    const first = bindChartColumns({
      blockId: "b",
      settings: chart(sql),
      columns,
    });
    const second = bindChartColumns({
      blockId: "b",
      settings: {
        query: { sql: sql.replace('AS "cases"', 'AS "total"') },
        columns: {
          keyedBy: "columnId",
          vizConfig: first.vizConfig,
          registry: { ...first.registry, columns: [...first.registry.columns] },
        },
      },
      columns: [columns[0]!, { ...columns[1]!, name: "total" }],
    });
    expect(
      second.columns.map((column) => {
        return column.id;
      }),
    ).toEqual(
      first.columns.map((column) => {
        return column.id;
      }),
    );
  });
  it("binds a chart whose settings name columns", () => {
    const bound = bindChartColumns({
      blockId: "b",
      settings: chart(sql),
      columns,
    });
    expect(
      AvaVizConfigs.toUiVizConfig({
        config: bound.vizConfig,
        columns: bound.columns,
      }).config,
    ).toMatchObject({ vizType: "bar", xAxisKey: "county" });
  });
});
