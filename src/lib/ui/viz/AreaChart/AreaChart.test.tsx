import { beforeEach, describe, expect, it, vi } from "vitest";
import { AreaChart } from "@/lib/ui/viz/AreaChart/AreaChart";
import { render } from "@/test-utils";
import type { AreaSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ComponentProps, ReactNode } from "react";
import type { YAxisProps } from "recharts";

const yAxisMock = vi.fn<(props: YAxisProps) => void>();
const areaMock = vi.fn<(props: { type?: string }) => void>();

// `AreaChart` renders Recharts elements directly, so record their props.
vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children?: ReactNode }) => {
      return <div>{children}</div>;
    },
    AreaChart: ({ children }: { children?: ReactNode }) => {
      return <svg>{children}</svg>;
    },
    CartesianGrid: () => {
      return null;
    },
    Tooltip: () => {
      return null;
    },
    XAxis: () => {
      return null;
    },
    YAxis: (props: YAxisProps) => {
      yAxisMock(props);
      return null;
    },
    Area: (props: { type?: string }) => {
      areaMock(props);
      return null;
    },
  };
});

const DATA = [
  { month: "Jan", open: 1, closed: 3 },
  { month: "Feb", open: 2, closed: 2 },
];
const SERIES: AreaSeries[] = [
  { renderAs: "area", key: "open" },
  { renderAs: "area", key: "closed" },
];

function _renderArea(
  props: Partial<ComponentProps<typeof AreaChart>> = {},
): void {
  render(
    <AreaChart
      data={DATA}
      xAxisKey="month"
      series={SERIES}
      height={400}
      {...props}
    />,
  );
}

function _formatYTick(value: number): string | undefined {
  return yAxisMock.mock.lastCall?.[0].tickFormatter?.(value, 0);
}

beforeEach(() => {
  yAxisMock.mockClear();
  areaMock.mockClear();
});

describe("AreaChart", () => {
  it("labels a stacked axis of whole numbers without decimals", () => {
    _renderArea({ layout: "stacked" });
    expect(_formatYTick(3)).toBe("3");
    expect(yAxisMock.mock.lastCall?.[0].allowDecimals).toBe(false);
  });

  it("labels a 100% stacked axis with percentages", () => {
    _renderArea({ layout: "percent" });
    expect(_formatYTick(0.25)).toBe("25%");
  });

  it("draws straight segments when no curve is saved", () => {
    _renderArea();
    expect(areaMock.mock.lastCall?.[0].type).toBe("linear");
  });

  it("keeps a saved curve", () => {
    _renderArea({
      series: [{ renderAs: "area", key: "open", curveType: "monotone" }],
    });
    expect(areaMock.mock.lastCall?.[0].type).toBe("monotone");
  });
});
