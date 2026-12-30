/** Exercises duplicate column holds and automatic drawings through settings. */
import { expect, it, vi } from "vitest";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { fireEvent, screen, waitFor } from "@/test-utils";
import { bindChartColumns } from "../ChartGadget/bindChartColumns/bindChartColumns";
import { emptyChartSettings } from "../ChartGadget/chartQuestionHelpers/chartQuestionHelpers";
import {
  columns,
  makeSavedChartSettings,
  sql,
} from "./chartColumnEdits.fixtures";
import {
  drawChartSettings,
  generate,
  run,
  runChartSql,
} from "./chartColumnEdits.testUtils";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";

const { ChartGadgetSettings } =
  await import("../ChartGadget/ChartGadgetSettings");

it.each(["pie", "bar"] as const)(
  "holds a duplicated %s slot on Run and later binds",
  async (vizType) => {
    const initial = makeSavedChartSettings();
    if (initial.columns.keyedBy !== "columnId") {
      throw new Error("Expected saved column IDs");
    }
    const config = AvaVizConfigs.convertVizConfig(
      initial.columns.vizConfig,
      vizType,
    );
    const resultColumns: QueryResult.Column[] =
      vizType === "pie"
        ? [...columns, columns[1]!, { name: "population", dataType: "double" }]
        : [
            columns[0]!,
            columns[0]!,
            { name: "district", dataType: "varchar" },
            columns[1]!,
          ];
    const editedSql =
      vizType === "pie"
        ? "SELECT 'Kern' AS county, 3 AS cases, 25 AS cases, 200 AS population"
        : "SELECT 'Kern' AS county, 'Santa Clara' AS county, 'East' AS district, 3 AS cases";
    const changed = vi.fn();
    run.mockResolvedValueOnce({
      ...QueryResult.makeEmpty(),
      columns: resultColumns,
    });
    drawChartSettings(
      <ChartGadgetSettings
        settings={{
          ...initial,
          columns: { ...initial.columns, vizConfig: config },
        }}
        onChange={changed}
      />,
    );
    await runChartSql(editedSql);
    await waitFor(() => {
      return expect(changed).toHaveBeenCalledOnce();
    });
    const saved = changed.mock.lastCall![0] as Settings;
    const savedConfig = saved.columns.vizConfig;
    if (config.vizType === "pie" && savedConfig.vizType === "pie") {
      expect(savedConfig.valueKey).toBe(config.valueKey);
    } else if (config.vizType === "bar" && savedConfig.vizType === "bar") {
      expect(savedConfig.xAxisKey).toBe(config.xAxisKey);
      expect(savedConfig.series[0]).toMatchObject({
        label: "Cases!",
        color: "#123456",
      });
    } else {
      throw new Error("Expected the saved drawing type");
    }
    const bound = bindChartColumns({
      blockId: "b",
      settings: saved,
      columns: resultColumns,
    });
    expect(bound.vizConfig).toEqual(savedConfig);
    expect(
      AvaVizConfigs.isSatisfiedByColumns({
        config: bound.vizConfig,
        columns: bound.columns,
      }),
    ).toBe(false);
    expect(
      AvaVizConfigs.toUiVizConfig({
        config: bound.vizConfig,
        columns: bound.columns,
      }).config,
    ).toMatchObject(
      vizType === "pie"
        ? { nameKey: "county", valueKey: undefined }
        : {
            xAxisKey: undefined,
            series: [{ key: "cases", label: "Cases!", color: "#123456" }],
          },
    );
  },
);

it.each(["Run", "Ask"] as const)(
  "keeps an automatic chart drawable after a first Run followed by %s",
  async (nextAction) => {
    const changed = vi.fn();
    const view = drawChartSettings(
      <ChartGadgetSettings settings={emptyChartSettings} onChange={changed} />,
    );
    run.mockResolvedValueOnce({ ...QueryResult.makeEmpty(), columns });
    await runChartSql(sql);
    await waitFor(() => {
      return expect(changed).toHaveBeenCalledOnce();
    });
    const first = changed.mock.lastCall![0] as Settings;
    const firstBound = bindChartColumns({
      blockId: "b",
      settings: first,
      columns,
    });
    expect(
      AvaVizConfigs.isSatisfiedByColumns({
        config: firstBound.vizConfig,
        columns: firstBound.columns,
      }),
    ).toBe(true);
    view.rerender(<ChartGadgetSettings settings={first} onChange={changed} />);
    const nextSql = sql.replaceAll("cases", "deaths");
    const nextColumns: QueryResult.Column[] = [
      columns[0]!,
      { name: "deaths", dataType: "double" },
    ];
    if (nextAction === "Run") {
      run.mockResolvedValueOnce({
        ...QueryResult.makeEmpty(),
        columns: nextColumns,
      });
      await runChartSql(nextSql);
    } else {
      generate.mockResolvedValueOnce({ sql: nextSql });
      fireEvent.click(
        screen.getByRole("button", { name: "Ask in your own words" }),
      );
      fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), {
        target: { value: "Deaths by county?" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    }
    await waitFor(() => {
      return expect(changed).toHaveBeenCalledTimes(2);
    });
    const saved = changed.mock.lastCall![0] as Settings;
    const bound = bindChartColumns({
      blockId: "b",
      settings: saved,
      columns: nextColumns,
    });
    expect(
      AvaVizConfigs.toUiVizConfig({
        config: bound.vizConfig,
        columns: bound.columns,
      }).config,
    ).toMatchObject({ series: [{ key: "deaths" }] });
    expect(
      AvaVizConfigs.isSatisfiedByColumns({
        config: bound.vizConfig,
        columns: bound.columns,
      }),
    ).toBe(true);
    expect(first.columns).toEqual(emptyChartSettings.columns);
    expect(saved.columns).toEqual(emptyChartSettings.columns);
  },
);
