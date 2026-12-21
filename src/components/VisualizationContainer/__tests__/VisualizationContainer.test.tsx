import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@/test-utils";
import { VisualizationContainerTestFixtures } from "./VisualizationContainerTestFixtures";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { UnknownDataFrame } from "@avandar/utils";

const { notifyWarningMock } = vi.hoisted<{
  notifyWarningMock: ReturnType<typeof vi.fn>;
}>(() => {
  return { notifyWarningMock: vi.fn() };
});

vi.mock("@/utils/notifications/notify", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/utils/notifications/notify")>();
  return {
    ...actual,
    notifyWarning: notifyWarningMock,
  };
});

vi.mock("@/lib/ui/viz/DataGrid", () => {
  return {
    DataGrid: (props: {
      columnNames: readonly string[];
      data: UnknownDataFrame;
      bucketGrains?: Readonly<Record<string, string>>;
    }) => {
      return (
        <div
          data-testid="data-grid"
          data-row-count={props.data.length}
          data-bucket-grains={JSON.stringify(props.bucketGrains ?? {})}
        >
          {props.columnNames.map((name) => {
            return <span key={name}>{name}</span>;
          })}
        </div>
      );
    },
  };
});

vi.mock("@/lib/ui/viz/BarChart/BarChart", () => {
  return {
    BarChart: (props: {
      xAxisKey?: string;
      series?: ReadonlyArray<{ key: string }>;
      data: UnknownDataFrame;
    }) => {
      return (
        <div
          data-testid="bar-chart"
          data-x={props.xAxisKey}
          data-y={props.series?.[0]?.key}
          data-row-count={props.data.length}
        />
      );
    },
  };
});

vi.mock("@/lib/ui/viz/LineChart/LineChart", () => {
  return {
    LineChart: (props: {
      xAxisKey?: string;
      series?: ReadonlyArray<{ key: string }>;
    }) => {
      return (
        <div
          data-testid="line-chart"
          data-x={props.xAxisKey}
          data-y={props.series?.[0]?.key}
        />
      );
    },
  };
});

vi.mock("@/lib/ui/viz/AreaChart", () => {
  return {
    AreaChart: (props: {
      xAxisKey?: string;
      series?: ReadonlyArray<{ key: string }>;
    }) => {
      return (
        <div
          data-testid="area-chart"
          data-x={props.xAxisKey}
          data-y={props.series?.[0]?.key}
        />
      );
    },
  };
});

vi.mock("@/lib/ui/viz/ScatterChart/ScatterChart", () => {
  return {
    ScatterChart: (props: {
      series?: ReadonlyArray<{ xKey: string; key: string }>;
    }) => {
      return (
        <div
          data-testid="scatter-chart"
          data-x={props.series?.[0]?.xKey}
          data-y={props.series?.[0]?.key}
        />
      );
    },
  };
});

vi.mock("@/lib/ui/viz/PieChart", () => {
  return {
    PieChart: (props: { nameKey?: string; valueKey?: string }) => {
      return (
        <div
          data-testid="pie-chart"
          data-name={props.nameKey}
          data-value={props.valueKey}
        />
      );
    },
  };
});

vi.mock("@/lib/ui/viz/FunnelChart", () => {
  return {
    FunnelChart: (props: { nameKey?: string; valueKey?: string }) => {
      return (
        <div
          data-testid="funnel-chart"
          data-name={props.nameKey}
          data-value={props.valueKey}
        />
      );
    },
  };
});

vi.mock("@/lib/ui/viz/RadarChart/RadarChart", () => {
  return {
    RadarChart: (props: {
      nameKey?: string;
      series?: ReadonlyArray<{ key: string }>;
    }) => {
      return (
        <div
          data-testid="radar-chart"
          data-name={props.nameKey}
          data-value={props.series?.[0]?.key}
        />
      );
    },
  };
});

vi.mock("@/lib/ui/viz/BubbleChart", () => {
  return {
    BubbleChart: (props: {
      series?: ReadonlyArray<{ xKey: string; key: string; sizeKey: string }>;
    }) => {
      return (
        <div
          data-testid="bubble-chart"
          data-x={props.series?.[0]?.xKey}
          data-y={props.series?.[0]?.key}
          data-size={props.series?.[0]?.sizeKey}
        />
      );
    },
  };
});

const { renderViz } = VisualizationContainerTestFixtures;

describe("VisualizationContainer", () => {
  beforeEach(() => {
    notifyWarningMock.mockClear();
  });

  it("renders the data grid for the 'table' viz type", () => {
    renderViz({ vizType: "table" });
    const grid = screen.getByTestId("data-grid");
    expect(grid).toBeInTheDocument();
    expect(grid).toHaveTextContent("category");
    expect(grid).toHaveTextContent("value");
  });

  it("renders the bar chart with the chosen axes", () => {
    renderViz({
      vizType: "bar",
      xAxisKey: "category" as QueryColumn.Id,
      series: [{ renderAs: "bar", key: "value" as QueryColumn.Id }],
      layout: "group",
      withLegend: true,
    });
    const bar = screen.getByTestId("bar-chart");
    expect(bar).toHaveAttribute("data-x", "category");
    expect(bar).toHaveAttribute("data-y", "value");
  });

  it("shows how to finish a bar chart that is missing its axes", () => {
    renderViz({
      vizType: "bar",
      xAxisKey: undefined,
      series: [],
      layout: "group",
      withLegend: true,
    });
    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Finish setting up this chart" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open chart settings" }),
    ).not.toBeInTheDocument();
  });

  it("shows how to finish a chart whose columns left the result", () => {
    renderViz({
      vizType: "line",
      xAxisKey: "gone" as QueryColumn.Id,
      series: [{ renderAs: "line", key: "also-gone" as QueryColumn.Id }],
      withLegend: true,
    });
    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Finish setting up this chart" }),
    ).toBeInTheDocument();
  });

  it("offers repair instead of drawing a restored comparison with a missing series", () => {
    const onOpenVizSettings = vi.fn();
    renderViz(
      {
        vizType: "bar",
        xAxisKey: "category" as QueryColumn.Id,
        series: [
          { renderAs: "bar", key: "value" as QueryColumn.Id },
          { renderAs: "bar", key: "missing" as QueryColumn.Id },
        ],
        layout: "group",
        withLegend: true,
      },
      undefined,
      { onOpenVizSettings },
    );

    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Open chart settings" }),
    );
    expect(onOpenVizSettings).toHaveBeenCalledOnce();
  });

  it("passes the chart settings opener to an unfinished chart", () => {
    const onOpenVizSettings = vi.fn();
    renderViz(
      { vizType: "funnel", nameKey: undefined, valueKey: undefined },
      undefined,
      { onOpenVizSettings },
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Open chart settings" }),
    );

    expect(onOpenVizSettings).toHaveBeenCalledOnce();
  });

  it("renders the line chart with the chosen axes", () => {
    renderViz({
      vizType: "line",
      xAxisKey: "category" as QueryColumn.Id,
      series: [
        {
          renderAs: "line",
          key: "value" as QueryColumn.Id,
          curveType: "monotone",
        },
      ],
      withLegend: false,
    });
    const line = screen.getByTestId("line-chart");
    expect(line).toHaveAttribute("data-x", "category");
    expect(line).toHaveAttribute("data-y", "value");
  });

  it("renders the area chart with the chosen axes", () => {
    renderViz({
      vizType: "area",
      xAxisKey: "category" as QueryColumn.Id,
      series: [
        {
          renderAs: "area",
          key: "value" as QueryColumn.Id,
          curveType: "linear",
        },
      ],
      layout: "default",
      withLegend: false,
    });
    const area = screen.getByTestId("area-chart");
    expect(area).toHaveAttribute("data-x", "category");
    expect(area).toHaveAttribute("data-y", "value");
  });

  it("renders the scatter chart with the chosen axes", () => {
    renderViz({
      vizType: "scatter",
      series: [
        { xKey: "value" as QueryColumn.Id, key: "score" as QueryColumn.Id },
      ],
    });
    const scatter = screen.getByTestId("scatter-chart");
    expect(scatter).toHaveAttribute("data-x", "value");
    expect(scatter).toHaveAttribute("data-y", "score");
  });

  it("renders the pie chart with the chosen name and value", () => {
    renderViz({
      vizType: "pie",
      nameKey: "category" as QueryColumn.Id,
      valueKey: "value" as QueryColumn.Id,
      isDonut: false,
      withLabels: true,
      labelsType: "value",
    });
    const pie = screen.getByTestId("pie-chart");
    expect(pie).toHaveAttribute("data-name", "category");
    expect(pie).toHaveAttribute("data-value", "value");
  });

  it("renders the funnel chart with the chosen name and value", () => {
    renderViz({
      vizType: "funnel",
      nameKey: "category" as QueryColumn.Id,
      valueKey: "value" as QueryColumn.Id,
    });
    const funnel = screen.getByTestId("funnel-chart");
    expect(funnel).toHaveAttribute("data-name", "category");
    expect(funnel).toHaveAttribute("data-value", "value");
  });

  it("renders the radar chart with the chosen name and value", () => {
    renderViz({
      vizType: "radar",
      nameKey: "category" as QueryColumn.Id,
      series: [{ key: "value" as QueryColumn.Id }],
      withLegend: true,
    });
    const radar = screen.getByTestId("radar-chart");
    expect(radar).toHaveAttribute("data-name", "category");
    expect(radar).toHaveAttribute("data-value", "value");
  });

  it("renders the bubble chart with the chosen axes and size", () => {
    renderViz({
      vizType: "bubble",
      series: [
        {
          xKey: "value" as QueryColumn.Id,
          key: "score" as QueryColumn.Id,
          sizeKey: "value" as QueryColumn.Id,
        },
      ],
    });
    const bubble = screen.getByTestId("bubble-chart");
    expect(bubble).toHaveAttribute("data-x", "value");
    expect(bubble).toHaveAttribute("data-y", "score");
    expect(bubble).toHaveAttribute("data-size", "value");
  });

  it("shows the missing plugin placeholder for a plugin chart", async () => {
    renderViz({
      vizType: "plugin",
      pluginId: "avandar.epidemiology",
      pluginVizId: "epicurve",
      columnSettings: {},
      settings: {},
    });
    expect(await screen.findByText("Plugin not available")).toBeInTheDocument();
    expect(screen.getByText(/avandar\.epidemiology/)).toBeInTheDocument();
  });
});
