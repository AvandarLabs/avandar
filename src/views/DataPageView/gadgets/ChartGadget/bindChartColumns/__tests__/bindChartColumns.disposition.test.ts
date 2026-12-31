import { describe, expect, it } from "vitest";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig";
import { bindChartColumns } from "../bindChartColumns";
import {
  columns,
  dispositionColumns,
  editDrawing,
  makeSavedDrawing,
  saveBoundDrawing,
} from "./bindChartColumns.fixtures";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

describe("confirmed column disposition", () => {
  it.each(["pie", "funnel"] as const)(
    "holds a duplicated %s value while an absent name gets an unrelated default",
    (vizType) => {
      const settings = makeSavedDrawing(vizType);
      const resultColumns: QueryResult.Column[] = [
        { name: "district", dataType: "varchar" },
        columns[1]!,
        columns[1]!,
        dispositionColumns[3]!,
      ];
      const edited = editDrawing({
        settings,
        resultColumns,
        query:
          "SELECT district, sum(cases) AS cases, avg(cases) AS cases, sum(population) AS population FROM a GROUP BY 1",
      });
      expect(edited.vizConfig).toMatchObject({
        valueKey:
          "valueKey" in settings.columns.vizConfig
            ? settings.columns.vizConfig.valueKey
            : undefined,
      });
      expect(
        AvaVizConfigs.toUiVizConfig({
          config: edited.vizConfig,
          columns: edited.columns,
        }).config,
      ).toMatchObject({ nameKey: "district", valueKey: undefined });
      const rebound = bindChartColumns({
        blockId: "b",
        settings: saveBoundDrawing({
          bound: edited,
          query: edited.registry.sqlKey,
        }),
        columns: resultColumns,
      });
      expect(rebound.vizConfig).toEqual(edited.vizConfig);
      expect(
        AvaVizConfigs.isSatisfiedByColumns({
          config: rebound.vizConfig,
          columns: rebound.columns,
        }),
      ).toBe(false);
    },
  );

  it.each(["pie", "funnel"] as const)(
    "fills an absent %s value from the remaining result",
    (vizType) => {
      const edited = editDrawing({
        settings: makeSavedDrawing(vizType),
        resultColumns: [columns[0]!, dispositionColumns[2]!],
      });
      expect(
        AvaVizConfigs.toUiVizConfig({
          config: edited.vizConfig,
          columns: edited.columns,
        }).config,
      ).toMatchObject({ nameKey: "county", valueKey: "deaths" });
      expect(
        AvaVizConfigs.isSatisfiedByColumns({
          config: edited.vizConfig,
          columns: edited.columns,
        }),
      ).toBe(true);
    },
  );

  it.each(["bar", "line", "area", "radar"] as const)(
    "holds a duplicated %s axis while uniquely remapping its styled series",
    (vizType) => {
      const settings = makeSavedDrawing(vizType);
      const before = settings.columns.vizConfig;
      const resultColumns: QueryResult.Column[] = [
        columns[0]!,
        ...dispositionColumns,
        { name: "district", dataType: "varchar" },
      ];
      const edited = editDrawing({ settings, resultColumns });
      const axis = vizType === "radar" ? "nameKey" : "xAxisKey";
      const priorAxis = makeColumnSlotsFromAvaVizConfig(before).find((slot) => {
        return slot.target === axis;
      });
      expect(edited.vizConfig).toMatchObject({ [axis]: priorAxis!.key });
      expect(
        AvaVizConfigs.toUiVizConfig({
          config: edited.vizConfig,
          columns: edited.columns,
        }).config,
      ).toMatchObject({
        [axis]: undefined,
        series: [{ key: "cases", label: "Chosen measure", color: "#123456" }],
      });
      if (!("series" in before) || !("series" in edited.vizConfig)) {
        throw new Error("Expected series");
      }
      expect(edited.vizConfig.series[0]!.key).not.toBe(before.series[0]!.key);
      expect(
        AvaVizConfigs.isSatisfiedByColumns({
          config: edited.vizConfig,
          columns: edited.columns,
        }),
      ).toBe(false);
    },
  );

  it.each([
    "pie",
    "funnel",
    "bar",
    "line",
    "area",
    "radar",
    "scatter",
    "bubble",
    "table",
  ] as const)(
    "keeps %s column choices and series styles on a unique aggregate edit",
    (vizType) => {
      const settings = makeSavedDrawing(vizType);
      if (settings.columns.keyedBy !== "columnId") {
        throw new Error("Expected saved column IDs");
      }
      const edited = editDrawing({
        settings,
        resultColumns: dispositionColumns,
      });
      expect(
        AvaVizConfigs.toUiVizConfig({
          config: edited.vizConfig,
          columns: edited.columns,
        }),
      ).toEqual(
        AvaVizConfigs.toUiVizConfig({
          config: settings.columns.vizConfig,
          columns: settings.columns.registry.columns,
        }),
      );
      expect(
        AvaVizConfigs.isSatisfiedByColumns({
          config: edited.vizConfig,
          columns: edited.columns,
        }),
      ).toBe(true);
    },
  );

  it.each(["unique", "absent", "duplicate"] as const)(
    "keeps plugin slot disposition %s without adding defaults",
    (disposition) => {
      const settings = makeSavedDrawing("bar");
      if (
        settings.columns.keyedBy !== "columnId" ||
        !("series" in settings.columns.vizConfig)
      ) {
        throw new Error("Expected saved series");
      }
      const id = settings.columns.vizConfig.series[0]!.key;
      settings.columns.vizConfig = {
        vizType: "plugin",
        pluginId: "example.plugin",
        pluginVizId: "chart",
        columnSettings: { measure: id, draft: undefined },
        settings: { custom: true },
      };
      const resultColumns =
        disposition === "absent"
          ? [columns[0]!]
          : disposition === "duplicate"
            ? [...columns, columns[1]!]
            : columns;
      const edited = editDrawing({ settings, resultColumns });
      const expected =
        disposition === "absent"
          ? undefined
          : disposition === "duplicate"
            ? id
            : edited.columns.find((column) => {
                return column.name === "cases";
              })!.id;
      expect(edited.vizConfig).toEqual({
        ...settings.columns.vizConfig,
        columnSettings: { measure: expected, draft: undefined },
      });
    },
  );
});
