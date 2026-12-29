import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AreaChart } from "@/lib/ui/viz/AreaChart/AreaChart";
import { BarChart } from "@/lib/ui/viz/BarChart/BarChart";
import { LineChart } from "@/lib/ui/viz/LineChart/LineChart";
import { render, waitFor } from "@/test-utils";

const CHART_RECT = {
  width: 500,
  height: 300,
  top: 0,
  left: 0,
  bottom: 300,
  right: 500,
  x: 0,
  y: 0,
  toJSON: () => {
    return {};
  },
} satisfies DOMRect;

function _createFakeResizeObserver(
  callback: ResizeObserverCallback,
): ResizeObserver {
  const observer: ResizeObserver = {
    observe(target: Element): void {
      callback(
        [
          {
            target,
            contentRect: CHART_RECT,
            borderBoxSize: [],
            contentBoxSize: [],
            devicePixelContentBoxSize: [],
          },
        ],
        observer,
      );
    },
    unobserve(): void {
      // No-op in test observer.
    },
    disconnect(): void {
      // No-op in test observer.
    },
  };
  return observer;
}

function _getXAxisTickTexts(container: Readonly<HTMLElement>): string[] {
  return Array.from(
    container.querySelectorAll(
      ".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value",
    ),
  ).map((tick) => {
    return (tick.textContent ?? "").trim();
  });
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", _createFakeResizeObserver);
  const originalGetBoundingClientRect =
    HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      if (this.classList.contains("recharts-responsive-container")) {
        return CHART_RECT;
      }
      return originalGetBoundingClientRect.call(this);
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("category XAxis with nullish and unsupported cell values", () => {
  const nullData = [
    { x: "A", v: 10 },
    { x: null, v: 20 },
    { x: "B", v: 30 },
  ];

  it("renders all bars and aligned X ticks when a BarChart category is null", async () => {
    const { container } = render(
      <BarChart
        data={nullData}
        xAxisKey="x"
        series={[{ renderAs: "bar", key: "v" }]}
        height={300}
      />,
    );
    await waitFor(() => {
      expect(
        container.querySelectorAll(".recharts-bar-rectangle"),
      ).toHaveLength(3);
      expect(_getXAxisTickTexts(container)).toEqual(["A", "", "B"]);
    });
  });

  it("renders all dots and aligned X ticks when a LineChart category is null", async () => {
    const { container } = render(
      <LineChart
        data={nullData}
        xAxisKey="x"
        series={[{ renderAs: "line", key: "v", withDots: true }]}
        height={300}
      />,
    );
    await waitFor(() => {
      expect(container.querySelectorAll(".recharts-line-dot")).toHaveLength(3);
      expect(_getXAxisTickTexts(container)).toEqual(["A", "", "B"]);
    });
  });

  it("renders all dots and aligned X ticks when an AreaChart category is null", async () => {
    const { container } = render(
      <AreaChart
        data={nullData}
        xAxisKey="x"
        series={[{ renderAs: "area", key: "v", withDots: true }]}
        height={300}
      />,
    );
    await waitFor(() => {
      expect(container.querySelectorAll(".recharts-area-dot")).toHaveLength(3);
      expect(_getXAxisTickTexts(container)).toEqual(["A", "", "B"]);
    });
  });

  it("renders all marks and stringified ticks for boolean categories", async () => {
    const booleanData = [
      { x: true, v: 10 },
      { x: false, v: 20 },
    ];
    const bar = render(
      <BarChart
        data={booleanData}
        xAxisKey="x"
        series={[{ renderAs: "bar", key: "v" }]}
        height={300}
      />,
    );
    await waitFor(() => {
      expect(
        bar.container.querySelectorAll(".recharts-bar-rectangle"),
      ).toHaveLength(2);
      expect(_getXAxisTickTexts(bar.container)).toEqual(["true", "false"]);
    });

    const line = render(
      <LineChart
        data={booleanData}
        xAxisKey="x"
        series={[{ renderAs: "line", key: "v", withDots: true }]}
        height={300}
      />,
    );
    await waitFor(() => {
      expect(
        line.container.querySelectorAll(".recharts-line-dot"),
      ).toHaveLength(2);
      expect(_getXAxisTickTexts(line.container)).toEqual(["true", "false"]);
    });
  });

  it("preserves date formatting alongside a null category slot", async () => {
    const dateNullData = [
      { x: Date.UTC(2026, 8, 21), v: 10 },
      { x: null, v: 20 },
      { x: Date.UTC(2026, 8, 28), v: 30 },
    ];
    const { container } = render(
      <LineChart
        data={dateNullData}
        xAxisKey="x"
        dateColumns={new Set(["x"])}
        series={[{ renderAs: "line", key: "v", withDots: true }]}
        height={300}
      />,
    );
    await waitFor(() => {
      expect(container.querySelectorAll(".recharts-line-dot")).toHaveLength(3);
      expect(_getXAxisTickTexts(container)).toEqual(["Sep 21", "", "Sep 28"]);
    });
  });

  it("keeps distinct slots for repeated null categories", async () => {
    const repeatedNullData = [
      { x: "A", v: 10 },
      { x: null, v: 20 },
      { x: null, v: 30 },
    ];
    const { container } = render(
      <BarChart
        data={repeatedNullData}
        xAxisKey="x"
        series={[{ renderAs: "bar", key: "v" }]}
        height={300}
      />,
    );
    await waitFor(() => {
      expect(
        container.querySelectorAll(".recharts-bar-rectangle"),
      ).toHaveLength(3);
      expect(_getXAxisTickTexts(container)).toEqual(["A", "", ""]);
    });
  });
});
