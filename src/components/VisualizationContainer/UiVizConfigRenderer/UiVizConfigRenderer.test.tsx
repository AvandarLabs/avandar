import { describe, expect, it, vi } from "vitest";
import { VIZ_RENDER_LIMITS } from "$/config/GlobalVizConfig";
import { UiVizConfigRenderer } from "@/components/VisualizationContainer/UiVizConfigRenderer/UiVizConfigRenderer";
import { fireEvent, render, screen } from "@/test-utils";
import type { BuiltInUiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { UnknownDataFrame } from "@avandar/utils";

vi.mock("@/utils/notifications/notify", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/utils/notifications/notify")>();
  return { ...actual, notifyWarning: vi.fn() };
});

vi.mock("@/lib/ui/viz/DataGrid", () => {
  return {
    DataGrid: (props: { columnNames: readonly string[] }) => {
      return <div data-testid="data-grid">{props.columnNames.join(",")}</div>;
    },
  };
});

vi.mock("@/lib/ui/viz/BarChart/BarChart", () => {
  return {
    BarChart: (props: {
      xAxisKey?: string;
      series?: ReadonlyArray<{ key: string }>;
      data: UnknownDataFrame;
      barGap?: string;
    }) => {
      return (
        <div
          data-testid="bar-chart"
          data-x={props.xAxisKey}
          data-y={props.series?.[0]?.key}
          data-row-count={props.data.length}
          data-bar-gap={props.barGap}
        />
      );
    },
  };
});

const DATA: UnknownDataFrame = [
  { week: "2024-01-07", cases: 3 },
  { week: "2024-01-14", cases: 5 },
];

const NO_DATE_COLUMNS: ReadonlySet<string> = new Set();

/** One config per built-in chart type with its required columns unset. */
const INCOMPLETE_CONFIGS: readonly BuiltInUiVizConfig[] = [
  {
    vizType: "bar",
    xAxisKey: undefined,
    series: [],
    layout: "group",
    withLegend: false,
  },
  { vizType: "line", xAxisKey: undefined, series: [], withLegend: false },
  {
    vizType: "area",
    xAxisKey: undefined,
    series: [],
    layout: "default",
    withLegend: false,
  },
  { vizType: "scatter", series: [] },
  {
    vizType: "pie",
    nameKey: undefined,
    valueKey: undefined,
    isDonut: false,
    withLabels: false,
    labelsType: "value",
  },
  { vizType: "funnel", nameKey: undefined, valueKey: undefined },
  { vizType: "radar", nameKey: undefined, series: [], withLegend: false },
  { vizType: "bubble", series: [] },
];

/** Config field names and validator output a user must never be shown. */
const INTERNAL_TEXT =
  /xAxisKey|nameKey|valueKey|xKey|sizeKey|✖|→|\bat series\b/;

function _renderIncomplete(options: {
  uiVizConfig: BuiltInUiVizConfig;
  onOpenVizSettings?: () => void;
}): ReturnType<typeof render> {
  return render(
    <UiVizConfigRenderer
      uiVizConfig={options.uiVizConfig}
      data={DATA}
      dateColumns={NO_DATE_COLUMNS}
      columnNames={["week", "cases"]}
      onOpenVizSettings={options.onOpenVizSettings}
    />,
  );
}

describe("UiVizConfigRenderer", () => {
  it("draws the bar chart from the config's column names", () => {
    render(
      <UiVizConfigRenderer
        uiVizConfig={{
          vizType: "bar",
          xAxisKey: "week",
          series: [{ renderAs: "bar", key: "cases" }],
          layout: "group",
          withLegend: false,
        }}
        data={DATA}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["week", "cases"]}
      />,
    );
    const bar = screen.getByTestId("bar-chart");
    expect(bar).toHaveAttribute("data-x", "week");
    expect(bar).toHaveAttribute("data-y", "cases");
  });

  it("passes the config's bar gap to the bar chart", () => {
    render(
      <UiVizConfigRenderer
        uiVizConfig={{
          vizType: "bar",
          xAxisKey: "week",
          series: [{ renderAs: "bar", key: "cases" }],
          layout: "stack",
          barGap: "none",
          withLegend: false,
        }}
        data={DATA}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["week", "cases"]}
      />,
    );
    expect(screen.getByTestId("bar-chart")).toHaveAttribute(
      "data-bar-gap",
      "none",
    );
  });

  it("lists the given column names in the table view", () => {
    render(
      <UiVizConfigRenderer
        uiVizConfig={{ vizType: "table" }}
        data={DATA}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["cases", "week"]}
      />,
    );
    expect(screen.getByTestId("data-grid")).toHaveTextContent("cases,week");
  });

  it("passes at most the bar render limit of rows to the bar chart", () => {
    const barMax = VIZ_RENDER_LIMITS.bar.max;
    const overLimitData: UnknownDataFrame = Array.from(
      { length: barMax + 10 },
      (_, index) => {
        return { week: `week-${index}`, cases: index };
      },
    );
    render(
      <UiVizConfigRenderer
        uiVizConfig={{
          vizType: "bar",
          xAxisKey: "week",
          series: [{ renderAs: "bar", key: "cases" }],
          layout: "group",
          withLegend: false,
        }}
        data={overLimitData}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["week", "cases"]}
      />,
    );
    expect(screen.getByTestId("bar-chart")).toHaveAttribute(
      "data-row-count",
      String(barMax),
    );
  });

  describe.each(INCOMPLETE_CONFIGS)(
    "a $vizType chart missing its columns",
    (uiVizConfig) => {
      it("explains what to choose, in plain words", () => {
        const { container } = _renderIncomplete({ uiVizConfig });

        expect(
          screen.getByRole("heading", { name: "Finish setting up this chart" }),
        ).toBeInTheDocument();
        expect(container).not.toHaveTextContent(INTERNAL_TEXT);
      });

      it("offers no settings button where there are no chart settings", () => {
        _renderIncomplete({ uiVizConfig });

        expect(
          screen.queryByRole("button", { name: "Open chart settings" }),
        ).not.toBeInTheDocument();
      });

      it("opens the chart settings from its button", () => {
        const onOpenVizSettings = vi.fn();
        _renderIncomplete({ uiVizConfig, onOpenVizSettings });

        fireEvent.click(
          screen.getByRole("button", { name: "Open chart settings" }),
        );

        expect(onOpenVizSettings).toHaveBeenCalledOnce();
      });
    },
  );

  it("asks for only the missing axis when its name is blank", () => {
    _renderIncomplete({
      uiVizConfig: {
        vizType: "bar",
        xAxisKey: "   ",
        series: [{ renderAs: "bar", key: "cases" }],
        layout: "group",
        withLegend: false,
      },
    });
    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    expect(
      screen.getByText("Choose an X axis to draw this chart."),
    ).toBeInTheDocument();
  });

  it("asks for a series when the category is set but the series key is empty", () => {
    _renderIncomplete({
      uiVizConfig: {
        vizType: "radar",
        nameKey: "week",
        series: [{ key: "" }],
        withLegend: false,
      },
    });
    expect(
      screen.getByText("Add at least one series to draw this chart."),
    ).toBeInTheDocument();
  });

  it("asks for only the missing value column on a named funnel", () => {
    _renderIncomplete({
      uiVizConfig: { vizType: "funnel", nameKey: "week", valueKey: undefined },
    });
    expect(
      screen.getByText("Choose a value column to draw this chart."),
    ).toBeInTheDocument();
  });

  it("shows setup guidance for malformed saved chart settings", () => {
    const uiVizConfig: BuiltInUiVizConfig = JSON.parse(
      '{"vizType":"bar","xAxisKey":null,"series":null}',
    );
    _renderIncomplete({ uiVizConfig });
    expect(
      screen.getByText("Choose an X axis and at least one series to draw it."),
    ).toBeInTheDocument();
  });

  it("names the columns a bar chart needs", () => {
    _renderIncomplete({ uiVizConfig: INCOMPLETE_CONFIGS[0]! });

    expect(
      screen.getByText("Choose an X axis and at least one series to draw it."),
    ).toBeInTheDocument();
  });
});
