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

  it("shows a friendly empty state without internal keys instead of an incomplete bar chart", () => {
    const { container } = render(
      <UiVizConfigRenderer
        uiVizConfig={{
          vizType: "bar",
          xAxisKey: undefined,
          series: [{ renderAs: "bar", key: "cases" }],
          layout: "group",
          withLegend: false,
        }}
        data={DATA}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["week", "cases"]}
      />,
    );
    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Set up this chart" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Choose an X axis to draw this chart."),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(
      /xAxisKey|nameKey|valueKey|xKey|sizeKey|→ at|✖/,
    );
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Open chart settings" }),
    ).not.toBeInTheDocument();
  });

  it("shows chart-specific guidance with no internal keys across every built-in chart type", () => {
    const incompleteCases: ReadonlyArray<{
      config: Exclude<BuiltInUiVizConfig, { vizType: "table" }>;
      expectedGuidance: string;
    }> = [
      {
        config: {
          vizType: "bar",
          xAxisKey: undefined,
          series: [],
          layout: "group",
          withLegend: false,
        },
        expectedGuidance: "Choose an X axis and at least one series.",
      },
      {
        config: {
          vizType: "line",
          xAxisKey: undefined,
          series: [],
          withLegend: false,
        },
        expectedGuidance: "Choose an X axis and at least one series.",
      },
      {
        config: {
          vizType: "area",
          xAxisKey: "week",
          series: [],
          layout: "default",
          withLegend: false,
        },
        expectedGuidance: "Add at least one series to draw this chart.",
      },
      {
        config: {
          vizType: "scatter",
          series: [],
        },
        expectedGuidance: "Add at least one series with X and Y columns.",
      },
      {
        config: {
          vizType: "pie",
          nameKey: undefined,
          valueKey: undefined,
          isDonut: false,
          withLabels: false,
          labelsType: "value",
        },
        expectedGuidance: "Choose a name column and a value column.",
      },
      {
        config: {
          vizType: "funnel",
          nameKey: "week",
          valueKey: undefined,
        },
        expectedGuidance: "Choose a value column to draw this chart.",
      },
      {
        config: {
          vizType: "radar",
          nameKey: undefined,
          series: [],
          withLegend: false,
        },
        expectedGuidance: "Choose a category axis and at least one series.",
      },
      {
        config: {
          vizType: "bubble",
          series: [],
        },
        expectedGuidance:
          "Add at least one series with X, Y, and size columns.",
      },
    ];

    incompleteCases.forEach(({ config, expectedGuidance }) => {
      const { container, unmount } = render(
        <UiVizConfigRenderer
          uiVizConfig={config}
          data={DATA}
          dateColumns={NO_DATE_COLUMNS}
          columnNames={["week", "cases"]}
        />,
      );
      expect(
        screen.getByRole("heading", { name: "Set up this chart" }),
      ).toBeInTheDocument();
      expect(screen.getByText(expectedGuidance)).toBeInTheDocument();
      expect(container.textContent).not.toMatch(
        /xAxisKey|nameKey|valueKey|xKey|sizeKey|→ at|✖|\bat series\b/,
      );
      unmount();
    });
  });

  it("renders and triggers Open chart settings when onOpenVizSettings is provided", () => {
    const onOpenVizSettings = vi.fn();
    render(
      <UiVizConfigRenderer
        uiVizConfig={{
          vizType: "line",
          xAxisKey: undefined,
          series: [],
          withLegend: false,
        }}
        data={DATA}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["week", "cases"]}
        onOpenVizSettings={onOpenVizSettings}
      />,
    );

    const button = screen.getByRole("button", { name: "Open chart settings" });
    fireEvent.click(button);

    expect(onOpenVizSettings).toHaveBeenCalledTimes(1);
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

  it("rejects whitespace-only axis keys and renders the empty state instead of the chart", () => {
    render(
      <UiVizConfigRenderer
        uiVizConfig={{
          vizType: "bar",
          xAxisKey: "   ",
          series: [{ renderAs: "bar", key: "cases" }],
          layout: "group",
          withLegend: false,
        }}
        data={DATA}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["week", "cases"]}
      />,
    );

    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    expect(
      screen.getByText("Choose an X axis to draw this chart."),
    ).toBeInTheDocument();
  });

  it("renders the empty state safely when a malformed persisted config has non-string keys or non-array series", () => {
    const malformedBar = JSON.parse(
      '{"vizType":"bar","xAxisKey":null,"series":null,"layout":"group","withLegend":false}',
    ) as BuiltInUiVizConfig;

    render(
      <UiVizConfigRenderer
        uiVizConfig={malformedBar}
        data={DATA}
        dateColumns={NO_DATE_COLUMNS}
        columnNames={["week", "cases"]}
      />,
    );

    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Set up this chart" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Choose an X axis and at least one series."),
    ).toBeInTheDocument();
  });
});
