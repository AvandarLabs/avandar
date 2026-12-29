import { beforeEach, describe, expect, it, vi } from "vitest";
import { AreaChart } from "@/lib/ui/viz/AreaChart/AreaChart";
import { render } from "@/test-utils";
import type { AreaSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ComponentProps, ReactNode } from "react";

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
    YAxis: () => {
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

beforeEach(() => {
  areaMock.mockClear();
});

describe("AreaChart", () => {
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
