import { beforeEach, describe, expect, it, vi } from "vitest";
import { VIZ_RENDER_LIMITS } from "$/config/GlobalVizConfig";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { VisualizationContainer } from "@/components/VisualizationContainer/VisualizationContainer";
import { render, screen } from "@/test-utils";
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

vi.mock("@/lib/ui/viz/AreaChart/AreaChart", () => {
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

describe("VisualizationContainer table and render limits", () => {
  beforeEach(() => {
    notifyWarningMock.mockClear();
  });

  it("passes truncated data to bar charts over the render limit", () => {
    const barMax = VIZ_RENDER_LIMITS.bar!.max;
    const overLimitData: UnknownDataFrame = Array.from(
      { length: barMax + 50 },
      (_, index) => {
        return { category: `row-${index}`, value: index, score: index };
      },
    );

    renderViz({
      vizConfig: {
        vizType: "bar",
        xAxisKey: "category" as QueryColumn.Id,
        series: [{ renderAs: "bar", key: "value" as QueryColumn.Id }],
        layout: "group",
        withLegend: true,
      },
      data: overLimitData,
    });

    const bar = screen.getByTestId("bar-chart");
    expect(bar).toHaveAttribute("data-row-count", String(barMax));
    expect(notifyWarningMock).toHaveBeenCalledTimes(1);
  });

  it("does not truncate table data", () => {
    const rowCount = 500;
    const tableData: UnknownDataFrame = Array.from(
      { length: rowCount },
      (_, index) => {
        return { category: `row-${index}`, value: index, score: index };
      },
    );

    renderViz({ vizConfig: { vizType: "table" }, data: tableData });

    expect(screen.getByTestId("data-grid")).toHaveAttribute(
      "data-row-count",
      String(rowCount),
    );
    expect(notifyWarningMock).not.toHaveBeenCalled();
  });

  it("retains raw table metadata when a column cannot receive a unique identity", () => {
    render(
      <AvandarAppProvider>
        <VisualizationContainer
          columns={[]}
          rawColumns={[{ name: "unbound", dataType: "varchar" }]}
          data={[{ unbound: "value" }]}
          dateColumns={new Set()}
          vizConfig={{ vizType: "table" }}
        />
      </AvandarAppProvider>,
    );
    expect(screen.getByTestId("data-grid")).toHaveTextContent("unbound");
    expect(screen.getByTestId("data-grid")).toHaveAttribute(
      "data-row-count",
      "1",
    );
  });

  it("tells the table which period each per-period column holds", () => {
    render(
      <AvandarAppProvider>
        <VisualizationContainer
          columns={[
            {
              id: "temperature" as QueryColumn.Id,
              name: "Temperature",
              dataType: "varchar",
              isArray: true,
              bucketGrain: "month",
            },
            { id: "name" as QueryColumn.Id, name: "Name", dataType: "varchar" },
          ]}
          data={[{ Temperature: [], Name: "Ana" }]}
          dateColumns={new Set()}
          vizConfig={{ vizType: "table" }}
        />
      </AvandarAppProvider>,
    );
    expect(screen.getByTestId("data-grid")).toHaveAttribute(
      "data-bucket-grains",
      JSON.stringify({ Temperature: "month" }),
    );
  });
});
