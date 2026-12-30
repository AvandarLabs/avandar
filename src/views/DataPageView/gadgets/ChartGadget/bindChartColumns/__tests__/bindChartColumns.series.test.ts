import { describe, expect, it } from "vitest";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { bindChartColumns } from "../bindChartColumns";
import {
  columns,
  dispositionColumns,
  dispositionSql,
  editDrawing,
  makeSavedDrawing,
  saveBoundDrawing,
} from "./bindChartColumns.fixtures";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

describe("confirmed column disposition", () => {
  it.each([
    ["bar", "key"],
    ["line", "key"],
    ["area", "key"],
    ["radar", "key"],
    ["scatter", "key"],
    ["scatter", "xKey"],
    ["bubble", "key"],
    ["bubble", "xKey"],
    ["bubble", "sizeKey"],
  ] as const)(
    "retires an absent %s %s series without transferring its style or changing the draft",
    (vizType, target) => {
      const settings = makeSavedDrawing(vizType);
      const config = settings.columns.vizConfig;
      if (settings.columns.keyedBy !== "columnId" || !("series" in config)) {
        throw new Error("Expected saved series");
      }
      const slot = makeColumnSlotsFromAvaVizConfig(config).find((item) => {
        return item.target === `series.0.${target}`;
      });
      const absentName = settings.columns.registry.columns.find((column) => {
        return column.id === slot!.key;
      })!.name;
      const draft = {
        key: undefined,
        xKey: undefined,
        sizeKey: undefined,
        label: "Still choosing",
        color: "#654321",
      };
      const resultColumns = dispositionColumns.filter((column) => {
        return column.name !== absentName;
      });
      settings.columns.vizConfig = createPartialDoubleForTest<AvaVizConfig.T>({
        ...config,
        series: [...config.series, draft],
      });
      const edited = editDrawing({ settings, resultColumns });
      if (!("series" in edited.vizConfig)) {
        throw new Error("Expected series");
      }
      expect(edited.vizConfig.series).toHaveLength(2);
      expect(edited.vizConfig.series[1]).toStrictEqual(draft);
      expect(edited.vizConfig.series[0]).not.toHaveProperty("label");
      expect(edited.vizConfig.series[0]).not.toHaveProperty("color");
      const ui = AvaVizConfigs.toUiVizConfig({
        config: edited.vizConfig,
        columns: edited.columns,
      });
      expect(ui.issues).toEqual([]);
      expect("series" in ui.config && ui.config.series).toHaveLength(1);
      expect(
        AvaVizConfigs.isSatisfiedByColumns({
          config: edited.vizConfig,
          columns: edited.columns,
        }),
      ).toBe(true);
      const rebound = bindChartColumns({
        blockId: "b",
        settings: saveBoundDrawing({
          bound: edited,
          query: edited.registry.sqlKey,
        }),
        columns: resultColumns,
      });
      expect(rebound.vizConfig).toEqual(edited.vizConfig);
    },
  );

  it.each([
    ["bar", "key"],
    ["line", "key"],
    ["area", "key"],
    ["radar", "key"],
    ["scatter", "key"],
    ["scatter", "xKey"],
    ["bubble", "key"],
    ["bubble", "xKey"],
    ["bubble", "sizeKey"],
  ] as const)(
    "holds a duplicated %s %s series exactly as saved",
    (vizType, target) => {
      const settings = makeSavedDrawing(vizType);
      const config = settings.columns.vizConfig;
      if (settings.columns.keyedBy !== "columnId" || !("series" in config)) {
        throw new Error("Expected saved series");
      }
      const slot = makeColumnSlotsFromAvaVizConfig(config).find((item) => {
        return item.target === `series.0.${target}`;
      });
      const name = settings.columns.registry.columns.find((column) => {
        return column.id === slot!.key;
      })!.name;
      const duplicate = dispositionColumns.find((column) => {
        return column.name === name;
      })!;
      const edited = editDrawing({
        settings,
        resultColumns: [...dispositionColumns, duplicate],
        query: `${dispositionSql} LIMIT 5`,
      });
      expect(edited.vizConfig).toMatchObject({ series: config.series });
      expect(
        AvaVizConfigs.isSatisfiedByColumns({
          config: edited.vizConfig,
          columns: edited.columns,
        }),
      ).toBe(false);
    },
  );

  it.each(["bar", "line", "area", "radar", "scatter", "bubble"] as const)(
    "adds no %s default when a complete saved series remains",
    (vizType) => {
      const settings = makeSavedDrawing(vizType);
      const config = settings.columns.vizConfig;
      if (settings.columns.keyedBy !== "columnId" || !("series" in config)) {
        throw new Error("Expected saved series");
      }
      const populationId = settings.columns.registry.columns.find((column) => {
        return column.name === "population";
      })!.id;
      const valid = {
        ...config.series[0],
        key: populationId,
        xKey: populationId,
        sizeKey: populationId,
        label: "Population",
      };
      settings.columns.vizConfig = createPartialDoubleForTest<AvaVizConfig.T>({
        ...config,
        series: [...config.series, valid],
      });
      const edited = editDrawing({
        settings,
        resultColumns: [columns[0]!, dispositionColumns[3]!],
        query: `${dispositionSql} LIMIT 5`,
      });
      expect(edited.vizConfig).toMatchObject({ series: [valid] });
      expect(
        "series" in edited.vizConfig && edited.vizConfig.series,
      ).toHaveLength(1);
    },
  );

  it.each(["scatter", "bubble"] as const)(
    "keeps a partially keyed %s draft beside the automatic default",
    (vizType) => {
      const settings = makeSavedDrawing(vizType);
      const config = settings.columns.vizConfig;
      if (settings.columns.keyedBy !== "columnId" || !("series" in config)) {
        throw new Error("Expected saved series");
      }
      const xKey = settings.columns.registry.columns.find((column) => {
        return column.name === "cases";
      })!.id;
      const draft = {
        key: undefined,
        xKey,
        label: "Choose Y next",
        color: "#654321",
      };
      settings.columns.vizConfig = createPartialDoubleForTest<AvaVizConfig.T>({
        ...config,
        series: [...config.series, draft],
      });
      const edited = editDrawing({
        settings,
        resultColumns: [columns[0]!, columns[1]!, dispositionColumns[3]!],
        query: dispositionSql.replace(", sum(deaths) AS deaths", ""),
      });
      expect(
        "series" in edited.vizConfig && edited.vizConfig.series,
      ).toHaveLength(2);
      expect(
        "series" in edited.vizConfig && edited.vizConfig.series[1],
      ).toStrictEqual(draft);
      const ui = AvaVizConfigs.toUiVizConfig({
        config: edited.vizConfig,
        columns: edited.columns,
      });
      expect("series" in ui.config && ui.config.series).toHaveLength(1);
    },
  );
});
