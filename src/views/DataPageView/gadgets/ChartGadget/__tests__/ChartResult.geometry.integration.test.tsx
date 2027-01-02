/** Exercises the size of the actual plot rendered inside a page chart. */
import { noop } from "@avandar/utils";
import { afterEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { act, render } from "@/test-utils";
import { ChartResult } from "../ChartResult";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig";

const SETTINGS: ChartGadgetSettings = {
  query: { sql: "SELECT county, cases FROM records" },
  columns: {
    keyedBy: "columnName",
    vizConfig: {
      vizType: "bar",
      xAxisKey: "county",
      series: [{ key: "cases", renderAs: "bar" }],
      layout: "group",
      withLegend: false,
    },
  },
};

const RESULTS: QueryResult.T = {
  id: uuid<QueryResult.Id>(),
  columns: [
    { name: "county", dataType: "varchar" },
    { name: "cases", dataType: "bigint" },
  ],
  data: [{ county: "Kern", cases: 3 }],
  numRows: 1,
};

type LocalPlot = {
  label: string;
  root: string;
  vizConfig: UiVizConfig.T;
  width?: number;
  height: number;
};

const PIE = {
  vizType: "pie",
  nameKey: "county",
  valueKey: "cases",
  isDonut: false,
  withLabels: false,
  labelsType: "value",
} as const;

const LOCAL_PLOTS: readonly LocalPlot[] = [
  {
    label: "pie",
    root: ".mantine-PieChart-root",
    vizConfig: PIE,
    width: 300,
    height: 300,
  },
  {
    label: "labeled donut",
    root: ".mantine-DonutChart-root",
    vizConfig: { ...PIE, isDonut: true, withLabels: true },
    width: 380,
    height: 380,
  },
  {
    label: "funnel",
    root: ".mantine-FunnelChart-root",
    vizConfig: { vizType: "funnel", nameKey: "county", valueKey: "cases" },
    width: 300,
    height: 300,
  },
  {
    label: "radar",
    root: ".mantine-RadarChart-root",
    vizConfig: {
      vizType: "radar",
      nameKey: "county",
      series: [{ key: "cases" }],
      withLegend: false,
    },
    height: 300,
  },
];

function _stubPlotObservers(): Map<Element, ResizeObserverCallback> {
  const observers = new Map<Element, ResizeObserverCallback>();
  vi.stubGlobal(
    "ResizeObserver",
    function ResizeObserver(notify: ResizeObserverCallback) {
      return {
        observe: (element: Element) => {
          return observers.set(element, notify);
        },
        disconnect: () => {
          observers.forEach((read, element) => {
            if (read === notify) {
              observers.delete(element);
            }
          });
        },
      };
    },
  );
  return observers;
}

function _chartInContainer({
  hidden,
  settings,
}: Readonly<{
  hidden: boolean;
  settings: ChartGadgetSettings;
}>): React.ReactElement {
  return (
    <div hidden={hidden}>
      <ChartResult blockId="county" settings={settings} result={RESULTS} />
    </div>
  );
}

function _notifyPlotResize({
  observers,
  measure,
}: Readonly<{
  observers: Map<Element, ResizeObserverCallback>;
  measure: (element: Element) => DOMRect;
}>): void {
  act(() => {
    observers.forEach((notify, target) => {
      notify(
        [{ target, contentRect: measure(target) } as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    });
  });
}

function _renderChart({
  initialSize,
  localPlot,
}: Readonly<{ initialSize: DOMRect; localPlot?: Readonly<LocalPlot> }>) {
  let size = initialSize;
  const observers = _stubPlotObservers();
  const measure = (element: Element): DOMRect => {
    if (
      !localPlot ||
      !element.closest(localPlot.root) ||
      !size.width ||
      !size.height
    ) {
      return size;
    }
    return new DOMRect(0, 0, localPlot.width ?? size.width, localPlot.height);
  };
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function getBoundingClientRect(this: HTMLElement) {
      return measure(this);
    },
  );
  const settings: ChartGadgetSettings = localPlot
    ? {
        ...SETTINGS,
        columns: { keyedBy: "columnName", vizConfig: localPlot.vizConfig },
      }
    : SETTINGS;
  const { container, rerender } = render(
    _chartInContainer({ hidden: false, settings }),
  );
  return {
    plot: () => {
      return container.querySelector("svg.recharts-surface");
    },
    hide: (hidden: boolean) => {
      return rerender(_chartInContainer({ hidden, settings }));
    },
    resize: (width: number, height: number) => {
      size = new DOMRect(0, 0, width, height);
      _notifyPlotResize({ observers, measure });
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("mounts the plot only at a measured size and draws at the new size after resize", () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(noop);
  const chart = _renderChart({ initialSize: new DOMRect() });
  expect(chart.plot()).toBeNull();
  expect(
    warning.mock.calls.filter(([message]) => {
      return String(message).includes("of chart should be greater than 0");
    }),
  ).toEqual([]);

  chart.resize(320, 170);
  const plot = chart.plot();
  expect(plot).toHaveAttribute("width", "320");
  expect(plot).toHaveAttribute("height", "170");

  chart.resize(480, 220);
  expect(chart.plot()).toBe(plot);
  expect(plot).toHaveAttribute("width", "480");
  expect(plot).toHaveAttribute("height", "220");
});

it("keeps the plot mounted while the editor is hidden by a preview", () => {
  const chart = _renderChart({ initialSize: new DOMRect(0, 0, 320, 170) });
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

it.each(LOCAL_PLOTS)(
  "keeps the $label plot sized to its own chart root",
  (localPlot) => {
    const warning = vi.spyOn(console, "warn").mockImplementation(noop);
    const chart = _renderChart({ initialSize: new DOMRect(), localPlot });
    expect(chart.plot()).toBeNull();

    chart.resize(880, 440);
    const plot = chart.plot();
    expect(plot?.closest(localPlot.root)).not.toBeNull();
    expect(plot).toHaveAttribute("width", String(localPlot.width ?? 880));
    expect(plot).toHaveAttribute("height", String(localPlot.height));

    chart.hide(true);
    chart.resize(0, 0);
    expect(chart.plot()).toBe(plot);

    chart.hide(false);
    chart.resize(520, 140);
    expect(chart.plot()).toBe(plot);
    expect(plot).toHaveAttribute("width", String(localPlot.width ?? 520));
    expect(plot).toHaveAttribute("height", String(localPlot.height));
    expect(
      warning.mock.calls.filter(([message]) => {
        return String(message).includes("of chart should be greater than 0");
      }),
    ).toEqual([]);
  },
);
