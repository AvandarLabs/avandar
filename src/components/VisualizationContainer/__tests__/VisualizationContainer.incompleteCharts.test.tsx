import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@/test-utils";
import { VisualizationContainerTestFixtures } from "./VisualizationContainerTestFixtures";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

vi.mock("@/lib/ui/viz/BarChart/BarChart", () => {
  return {
    BarChart: () => {
      return <div data-testid="bar-chart" />;
    },
  };
});

vi.mock("@/lib/ui/viz/LineChart/LineChart", () => {
  return {
    LineChart: () => {
      return <div data-testid="line-chart" />;
    },
  };
});

vi.mock("@/lib/ui/viz/FunnelChart", () => {
  return {
    FunnelChart: () => {
      return <div data-testid="funnel-chart" />;
    },
  };
});

const { renderViz } = VisualizationContainerTestFixtures;

describe("VisualizationContainer incomplete charts", () => {
  it("shows how to finish a bar chart that is missing its axes", () => {
    renderViz({
      vizConfig: {
        vizType: "bar",
        xAxisKey: undefined,
        series: [],
        layout: "group",
        withLegend: true,
      },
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
      vizConfig: {
        vizType: "line",
        xAxisKey: "gone" as QueryColumn.Id,
        series: [{ renderAs: "line", key: "also-gone" as QueryColumn.Id }],
        withLegend: true,
      },
    });
    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Finish setting up this chart" }),
    ).toBeInTheDocument();
  });

  it("offers repair instead of drawing a restored comparison with a missing series", () => {
    const onOpenVizSettings = vi.fn();
    renderViz({
      vizConfig: {
        vizType: "bar",
        xAxisKey: "category" as QueryColumn.Id,
        series: [
          { renderAs: "bar", key: "value" as QueryColumn.Id },
          { renderAs: "bar", key: "missing" as QueryColumn.Id },
        ],
        layout: "group",
        withLegend: true,
      },
      onOpenVizSettings,
    });

    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Open chart settings" }),
    );
    expect(onOpenVizSettings).toHaveBeenCalledOnce();
  });

  it("passes the chart settings opener to an unfinished chart", () => {
    const onOpenVizSettings = vi.fn();
    renderViz({
      vizConfig: { vizType: "funnel", nameKey: undefined, valueKey: undefined },
      onOpenVizSettings,
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Open chart settings" }),
    );

    expect(onOpenVizSettings).toHaveBeenCalledOnce();
  });
});
