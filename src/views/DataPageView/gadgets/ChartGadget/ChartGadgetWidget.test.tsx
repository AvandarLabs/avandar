import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VIZ_RENDER_LIMITS } from "$/config/GlobalVizConfig";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import { render, screen } from "@/test-utils";
import { ChartGadgetWidget } from "./ChartGadgetWidget";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const mock = vi.hoisted(() => {
  return {
    rows: [] as Array<Record<string, unknown>>,
    date: false,
    pivot: false,
    paused: false,
  };
});
vi.mock(
  "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult",
  () => {
    return {
      useGadgetResult: () => {
        return {
          load: {
            status: mock.paused ? "paused" : "ready",
            result: {
              type: "rows",
              rows: {
                columns: [
                  { name: "county", dataType: mock.date ? "date" : "varchar" },
                  { name: "cases", dataType: "bigint" },
                ],
                data: mock.rows,
              },
            },
          },
        };
      },
    };
  },
);
vi.mock(
  "@/components/VisualizationContainer/useCategorySplitChartInput/useCategorySplitChartInput",
  () => {
    return {
      useCategorySplitChartInput: (input: {
        data: Array<Record<string, unknown>>;
      }) => {
        return mock.pivot
          ? {
              ...input,
              data: [
                ...new Map(
                  input.data.map((row) => {
                    return [row.county, row];
                  }),
                ).values(),
              ],
              splitColumnName: "sex",
            }
          : { ...input, splitColumnName: undefined };
      },
    };
  },
);
vi.mock("@/components/VisualizationContainer/VisualizationContainer", () => {
  return {
    VisualizationContainer: ({ data }: { data: unknown[] }) => {
      return (
        <div data-testid="rows" data-values={JSON.stringify(data)}>
          {data.length}
        </div>
      );
    },
  };
});

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 320, 180),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
});

const rows = [
  { county: "Kern", cases: 5 },
  { county: "Kern", cases: 1 },
  { county: "Alpine", cases: 4 },
  { county: "Yolo", cases: 3 },
];
const base: ChartGadgetSettings = {
  query: {
    sql: 'SELECT "county", "cases" FROM "a"',
    form: {
      datasetId: "a",
      show: { type: "rows" },
      by: { columnName: "county" },
      order: "largest",
    },
  },
  columns: {
    keyedBy: "columnName",
    vizConfig: {
      vizType: "bar",
      layout: "group",
      withLegend: false,
      xAxisKey: "county",
      series: [{ key: "cases", renderAs: "bar" }],
    },
  },
  topGroups: 2,
};
function draw(settings: ChartGadgetSettings): void {
  render(
    <ChartGadgetWidget
      block={{ id: "b", type: "gadget", kind: "chart", settings: {} }}
      settings={settings}
      data={{} as GadgetDataSource}
      filters={[]}
      mode="read"
    />,
  );
}
describe("ChartGadgetWidget group cut", () => {
  it("cuts an explicit size-ranked selection without dropping rows of a group", () => {
    mock.rows = rows;
    mock.date = false;
    draw(base);
    expect(screen.getByTestId("rows").textContent).toBe("3");
    expect(screen.getByText("Showing the top 2 of 3")).toBeTruthy();
  });
  it.each(["name", undefined] as const)(
    "does not cut groups ordered by %s",
    (order) => {
      mock.rows = rows;
      mock.date = false;
      draw({
        ...base,
        query: { ...base.query, form: { ...base.query.form!, order } },
      });
      expect(screen.getByTestId("rows").textContent).toBe("4");
      expect(screen.queryByText(/Showing the top/)).toBeNull();
    },
  );
  it("does not cut a date grouping even if it has a size order", () => {
    mock.rows = [
      { county: "2020-01-01", cases: 1 },
      { county: "2020-02-01", cases: 2 },
      { county: "2020-03-01", cases: 3 },
    ];
    mock.date = true;
    draw(base);
    expect(screen.getByTestId("rows").textContent).toBe("3");
    expect(screen.queryByText(/Showing the top/)).toBeNull();
  });
  it("caps an explicit count at the renderer limit while keeping every row of each group", () => {
    const limit = VIZ_RENDER_LIMITS.bar.max;
    mock.rows = Array.from({ length: limit + 1 }, (_, i) => {
      return {
        county: `group ${i}`,
        cases: i,
      };
    });
    mock.date = false;
    mock.pivot = false;
    draw({ ...base, topGroups: limit + 50 });
    expect(screen.getByTestId("rows").textContent).toBe(String(limit));
    expect(
      screen.getByText(`Showing the top ${limit} of ${limit + 1}`),
    ).toBeTruthy();
  });
  it("budgets complete unpivoted groups by rows", () => {
    const limit = VIZ_RENDER_LIMITS.pie.max;
    mock.rows = Array.from({ length: limit + 1 }, (_, i) => {
      return [
        { county: `group ${i}`, cases: i },
        { county: `group ${i}`, cases: i + 1 },
      ];
    }).flat();
    mock.date = false;
    mock.pivot = false;
    draw({
      ...base,
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "pie",
          nameKey: "county",
          valueKey: "cases",
          isDonut: false,
          withLabels: false,
          labelsType: "value",
        },
      },
      topGroups: limit + 1,
    });
    expect(screen.getByTestId("rows").textContent).toBe(String(limit));
    expect(
      screen.getByText(`Showing the top ${limit / 2} of ${limit + 1}`),
    ).toBeTruthy();
  });
  it("keeps all groups that fit after a category pivot", () => {
    const limit = VIZ_RENDER_LIMITS.bar.max;
    mock.rows = Array.from({ length: limit + 1 }, (_, i) => {
      return [
        { county: `group ${i}`, cases: i },
        { county: `group ${i}`, cases: i + 1 },
      ];
    }).flat();
    mock.date = false;
    mock.pivot = true;
    draw({ ...base, topGroups: limit });
    expect(screen.getByTestId("rows").textContent).toBe(String(limit));
    expect(
      screen.getByText(`Showing the top ${limit} of ${limit + 1}`),
    ).toBeTruthy();
    mock.pivot = false;
  });
  it("keeps complete ranked groups when a pivot on the question's split column exceeds the row limit", () => {
    const limit = VIZ_RENDER_LIMITS.bar.max;
    mock.rows = Array.from({ length: limit + 1 }, (_, i) => {
      return {
        county: `county ${i}`,
        district: i < limit - 1 ? "first" : "second",
        cases: 1,
      };
    });
    mock.date = false;
    mock.pivot = true;
    draw({
      ...base,
      query: {
        ...base.query,
        form: {
          ...base.query.form!,
          by: { columnName: "district" },
          splitBy: "county",
        },
      },
    });
    expect(screen.getByTestId("rows").textContent).toBe(String(limit - 1));
    expect(screen.getByText("Showing the top 1 of 2")).toBeTruthy();
    mock.pivot = false;
  });
  it("leaves an oversized first group to the renderer without a cut note", () => {
    const limit = VIZ_RENDER_LIMITS.pie.max;
    mock.rows = Array.from({ length: limit + 1 }, (_, i) => {
      return [
        { county: "first", cases: i },
        ...(i === 1 ? [{ county: "second", cases: 1 }] : []),
      ];
    }).flat();
    mock.date = false;
    mock.pivot = false;
    draw({
      ...base,
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "pie",
          nameKey: "county",
          valueKey: "cases",
          isDonut: false,
          withLabels: false,
          labelsType: "value",
        },
      },
      topGroups: 1,
    });
    expect(screen.getByTestId("rows").textContent).toBe(String(limit + 1));
    expect(
      screen.getByTestId("rows").getAttribute("data-values"),
    ).not.toContain("second");
    expect(screen.queryByText(/Showing the top/)).toBeNull();
  });
  it("does not cut date buckets even when result metadata is text", () => {
    mock.rows = rows;
    mock.date = false;
    draw({
      ...base,
      query: {
        ...base.query,
        form: {
          ...base.query.form!,
          by: { columnName: "county", every: "month" },
        },
      },
    });
    expect(screen.getByTestId("rows").textContent).toBe("4");
    expect(screen.queryByText(/Showing the top/)).toBeNull();
  });
  it("leaves results without an explicit count to the renderer", () => {
    mock.rows = Array.from({ length: 201 }, (_, i) => {
      return {
        county: `group ${i}`,
        cases: i,
      };
    });
    mock.date = false;
    draw({ ...base, topGroups: undefined });
    expect(screen.getByTestId("rows").textContent).toBe("201");
    expect(screen.queryByText(/Showing the top/)).toBeNull();
  });
  it("does not cut a legacy question without structured grouping", () => {
    mock.rows = rows;
    mock.date = false;
    draw({ ...base, query: { sql: base.query.sql } });
    expect(screen.getByTestId("rows").textContent).toBe("4");
    expect(screen.queryByText(/Showing the top/)).toBeNull();
  });
});

it("keeps retained rows when loading is paused", () => {
  mock.rows = rows;
  mock.paused = true;
  draw(base);
  expect(screen.getByTestId("rows")).toBeTruthy();
  mock.paused = false;
});

it("draws without a period when a valid date cannot be reparsed", () => {
  expect(
    `${formatQueryResultDate("+020202-01-01T00:00:00Z", { format: "YYYY-MM-DD" })}T00:00:00Z`,
  ).toBe("20202-01-01T00:00:00Z");
  mock.rows = [{ county: "+020202-01-01T00:00:00Z", cases: 1 }];
  mock.date = true;
  mock.pivot = false;
  draw(base);
  expect(screen.getByTestId("rows")).toBeTruthy();
  expect(screen.queryByText(/20202/)).toBeNull();
});
