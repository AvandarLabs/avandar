/** Exercises the size of the actual plot rendered inside a page chart. */
import { noop } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { act, render } from "@/test-utils";
import { ChartResult } from "../ChartResult";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

const SETTINGS: ChartGadgetSettings = {
  query: { sql: "SELECT county, cases FROM records" },
  columns: {
    keyedBy: "columnName",
    vizConfig: {
      vizType: "bar",
      xAxisKey: "county",
      series: [{ key: "cases", renderAs: "bar" }],
      withLegend: false,
    },
  },
};

const RESULTS: QueryResult.T = {
  id: uuid<QueryResult.Id>(),
  columns: [
    { name: "county", dataType: "varchar" },
    { name: "cases", dataType: "integer" },
  ],
  data: [{ county: "Kern", cases: 3 }],
  numRows: 1,
};

function _renderChart(initialSize: DOMRect) {
  let size = initialSize;
  const observers = new Map<Element, ResizeObserverCallback>();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => size);
  vi.stubGlobal("ResizeObserver", function ResizeObserver(notify: ResizeObserverCallback) {
    return {
      observe: (element: Element) => observers.set(element, notify),
      disconnect: () => {
        observers.forEach((read, element) => {
          if (read === notify) {
            observers.delete(element);
          }
        });
      },
    };
  });
  const view = (hidden: boolean) => (
    <div hidden={hidden}>
      <ChartResult blockId="county" settings={SETTINGS} result={RESULTS} />
    </div>
  );
  const { container, rerender } = render(view(false));
  return {
    plot: () => container.querySelector("svg.recharts-surface"),
    hide: (hidden: boolean) => rerender(view(hidden)),
    resize: (width: number, height: number) => {
      size = new DOMRect(0, 0, width, height);
      act(() => {
        observers.forEach((notify, target) => {
          notify([{ target, contentRect: size } as ResizeObserverEntry], {} as ResizeObserver);
        });
      });
    },
  };
}

it("mounts the plot only at a measured size and draws at the new size after resize", ({ onTestFinished }) => {
  onTestFinished(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const warning = vi.spyOn(console, "warn").mockImplementation(noop);
  const chart = _renderChart(new DOMRect());
  expect(chart.plot()).toBeNull();
  expect(warning.mock.calls.filter(([message]) => String(message).includes("of chart should be greater than 0"))).toEqual([]);

  chart.resize(320, 170);
  const plot = chart.plot();
  expect(plot).toHaveAttribute("width", "320");
  expect(plot).toHaveAttribute("height", "170");

  chart.resize(480, 220);
  expect(chart.plot()).toBe(plot);
  expect(plot).toHaveAttribute("width", "480");
  expect(plot).toHaveAttribute("height", "220");
});

it("keeps the plot mounted while the editor is hidden by a preview", ({ onTestFinished }) => {
  onTestFinished(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const chart = _renderChart(new DOMRect(0, 0, 320, 170));
  const plot = chart.plot();
  expect(plot).toHaveAttribute("width", "320");

  chart.hide(true);
  chart.resize(0, 0);
  expect(chart.plot()).toBe(plot);

  chart.hide(false);
  chart.resize(480, 220);
  expect(chart.plot()).toBe(plot);
  expect(plot).toHaveAttribute("width", "480");
});
