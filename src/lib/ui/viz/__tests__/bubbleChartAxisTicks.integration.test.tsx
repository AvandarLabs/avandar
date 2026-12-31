import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { BubbleChart } from "@/lib/ui/viz/BubbleChart";
import { render } from "@/test-utils";
import type { ReactNode } from "react";
import type { YAxisProps } from "recharts";

const rechartsYAxisMock = vi.fn<(props: YAxisProps) => void>();

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children?: ReactNode }) => {
      return <div>{children}</div>;
    },
    ScatterChart: ({ children }: { children?: ReactNode }) => {
      return <div>{children}</div>;
    },
    CartesianGrid: () => {
      return null;
    },
    Tooltip: () => {
      return null;
    },
    Legend: () => {
      return null;
    },
    XAxis: () => {
      return null;
    },
    YAxis: (props: YAxisProps) => {
      rechartsYAxisMock(props);
      return null;
    },
    ZAxis: () => {
      return null;
    },
    Scatter: () => {
      return null;
    },
  };
});

beforeEach(() => {
  rechartsYAxisMock.mockClear();
});

describe("BubbleChart axis ticks", () => {
  it("derives Y tick precision from plotted finite points rather than rows dropped for non-finite z", () => {
    render(
      <AvandarAppProvider>
        <BubbleChart
          data={[
            { x: 1, y: 0, z: 10 },
            { x: 2, y: 0.04, z: 20 },
            { x: 3, y: 1000, z: Number.NaN },
          ]}
          series={[{ key: "y", xKey: "x", sizeKey: "z" }]}
        />
      </AvandarAppProvider>,
    );
    const yTickFormatter = rechartsYAxisMock.mock.lastCall?.[0].tickFormatter;
    expect(
      [0, 0.01, 0.02, 0.03, 0.04].map((value) => {
        return yTickFormatter?.(value, 0);
      }),
    ).toEqual(["0", "0.01", "0.02", "0.03", "0.04"]);
  });
});
