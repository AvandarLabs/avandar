import { describe, expect, it } from "vitest";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { bindChartColumns } from "../bindChartColumns";
import {
  columns,
  dispositionColumns,
  dispositionSql,
  editDrawing,
  makeSavedDrawing,
  saveBoundDrawing,
} from "./bindChartColumns.fixtures";

describe("confirmed column disposition", () => {
  it.each([
    ["bar", "changed aggregation"],
    ["pie", "changed aggregation"],
    ["bar", "GROUP BY ALL"],
    ["pie", "GROUP BY ALL"],
    ["bar", "same expression"],
    ["pie", "same expression"],
  ] as const)(
    "keeps the %s choice after a case-only alias change with %s",
    (vizType, edit) => {
      const beforeSql =
        edit === "GROUP BY ALL"
          ? dispositionSql.replace("GROUP BY 1", "GROUP BY ALL")
          : dispositionSql;
      const initial = editDrawing({
        settings: makeSavedDrawing(vizType),
        query: beforeSql,
        resultColumns: dispositionColumns,
      });
      const settings = saveBoundDrawing({ bound: initial, query: beforeSql });
      const afterSql = (
        edit === "changed aggregation"
          ? beforeSql.replaceAll("sum", "avg")
          : beforeSql
      ).replace("AS cases", "AS CASES");
      const resultColumns = dispositionColumns.map((column) => {
        return column.name === "cases" ? { ...column, name: "CASES" } : column;
      });
      const edited = editDrawing({ settings, resultColumns, query: afterSql });
      expect(
        AvaVizConfigs.toUiVizConfig({
          config: edited.vizConfig,
          columns: edited.columns,
        }).config,
      ).toMatchObject(
        vizType === "bar"
          ? {
              xAxisKey: "county",
              series: [
                { key: "CASES", label: "Chosen measure", color: "#123456" },
              ],
            }
          : { nameKey: "county", valueKey: "CASES" },
      );
      expect(
        AvaVizConfigs.isSatisfiedByColumns({
          config: edited.vizConfig,
          columns: edited.columns,
        }),
      ).toBe(true);
      const rebound = bindChartColumns({
        blockId: "b",
        settings: saveBoundDrawing({ bound: edited, query: afterSql }),
        columns: resultColumns,
      });
      expect(rebound.vizConfig).toEqual(edited.vizConfig);
      if (edit === "same expression") {
        expect(
          edited.columns.find((column) => {
            return column.name === "CASES";
          })!.id,
        ).toBe(
          initial.columns.find((column) => {
            return column.name === "cases";
          })!.id,
        );
      }
    },
  );

  it("holds a saved series when the raw name collides case-insensitively", () => {
    const settings = makeSavedDrawing("bar");
    const edited = editDrawing({
      settings,
      resultColumns: [
        columns[0]!,
        { ...columns[1]!, name: "CASES" },
        { ...columns[1]!, name: "Cases" },
        dispositionColumns[3]!,
      ],
      query:
        "SELECT county, avg(cases) AS CASES, sum(cases) AS Cases, sum(population) AS population FROM a GROUP BY 1",
    });
    expect(edited.vizConfig).toMatchObject({
      series:
        "series" in settings.columns.vizConfig
          ? settings.columns.vizConfig.series
          : [],
    });
    expect(
      AvaVizConfigs.isSatisfiedByColumns({
        config: edited.vizConfig,
        columns: edited.columns,
      }),
    ).toBe(false);
  });
});
