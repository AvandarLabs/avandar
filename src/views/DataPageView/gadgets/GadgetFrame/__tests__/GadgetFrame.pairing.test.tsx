/** A drawing and what it says change together, never one before the other. */
import { prop } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { act, render, screen, waitFor } from "@/test-utils";
import { makeStubDataSource } from "../../data/makeStubDataSource.testUtils";
import { GadgetFrame } from "../GadgetFrame";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetLoad } from "../../GadgetDataSource.types";
import type { ReactElement } from "react";

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: { id: "actor" } };
        },
      };
    },
  };
});
vi.mock("@/components/VisualizationContainer/VisualizationContainer", () => {
  return {
    VisualizationContainer: ({
      columns,
      vizConfig,
    }: {
      columns: readonly QueryResult.ColumnWithId[];
      vizConfig: {
        xAxisKey?: string;
        series?: ReadonlyArray<{ key: string; renderAs: string }>;
      };
    }) => {
      const columnNames = new Map<string, string>(
        columns.map(({ id, name }) => {
          return [id, name];
        }),
      );
      return (
        <div
          data-testid="chart"
          data-axis={columnNames.get(vizConfig.xAxisKey ?? "")}
          data-series={JSON.stringify(
            vizConfig.series?.map(({ key, renderAs }) => {
              return { key: columnNames.get(key), renderAs };
            }),
          )}
        >
          {columns.map(prop("name")).join(",")}
        </div>
      );
    },
  };
});
vi.mock("@/views/GisApp/MapViewer/MapViewer", () => {
  return {
    MapViewer: ({ source }: { source: { mapId: string } }) => {
      return <div data-testid="map">{source.mapId}</div>;
    },
  };
});

const MAP_A = "00000000-0000-4000-8000-00000000000a";
const MAP_B = "00000000-0000-4000-8000-00000000000b";
const KERN = {
  applied: [
    {
      filterId: "county",
      label: "County",
      target: { datasetId: "a", columnName: "county" },
      test: { in: ["Kern"] },
    },
  ],
  skipped: [],
};

function _rows(row: Record<string, unknown>): GadgetLoad {
  return {
    status: "ready",
    result: {
      type: "rows",
      rows: {
        ...QueryResult.makeEmpty(),
        columns: Object.keys(row).map((name) => {
          return { name, dataType: "double" };
        }),
        data: [row],
        numRows: 1,
      },
    },
  };
}

function _number({
  column,
  name,
}: {
  column: string;
  name?: string;
}): DataPageDocument.GadgetBlock {
  return {
    id: "number",
    type: "gadget",
    kind: "number",
    ...(name ? { name } : {}),
    settings: {
      query: {
        sql: `SELECT sum(${column}) AS ${column}`,
        form: { datasetId: "a", show: { type: "sum", columnName: column } },
      },
      valueColumn: column,
    },
  };
}

function _chart({
  measure,
  field,
}: {
  measure: string;
  field: string;
}): DataPageDocument.GadgetBlock {
  return {
    id: "chart",
    type: "gadget",
    kind: "chart",
    settings: {
      query: {
        sql: `SELECT ${field}, sum(${measure}) AS ${measure} GROUP BY 1`,
        form: {
          datasetId: "a",
          show: { type: "sum", columnName: measure },
          by: { columnName: field },
        },
      },
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "bar",
          layout: "group",
          withLegend: false,
          xAxisKey: field,
          series: [{ key: measure, renderAs: "bar" }],
        },
      },
    },
  };
}

function _map(mapId: string): DataPageDocument.GadgetBlock {
  return {
    id: "map",
    type: "gadget",
    kind: "map",
    settings: {
      mapId,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };
}

/** A source that answers one load, and holds the next one until told to. */
function _makeHeldData(first: GadgetLoad) {
  const second = Promise.withResolvers<GadgetLoad>();
  const data = makeStubDataSource({ load: vi.fn() });
  vi.mocked(data.load)
    .mockResolvedValueOnce(first)
    .mockReturnValue(second.promise);
  vi.mocked(data.getMapSource).mockImplementation((mapId) => {
    return { mapId } as ReturnType<typeof data.getMapSource>;
  });
  return { data, second };
}

/** Draws a frame whose second load is held until the test settles it. */
function _setup(options: {
  block: DataPageDocument.GadgetBlock;
  first: GadgetLoad;
  mode?: "edit" | "read";
}) {
  const { data, second } = _makeHeldData(options.first);
  const client = new QueryClient();
  const frame = ({
    block,
    scope,
  }: {
    block: DataPageDocument.GadgetBlock;
    scope: BlockFilterScope;
  }): ReactElement => {
    return (
      <QueryClientProvider client={client}>
        <GadgetFrame
          block={block}
          data={data}
          mode={options.mode ?? "read"}
          scope={scope}
        />
      </QueryClientProvider>
    );
  };
  const view = render(
    frame({ block: options.block, scope: BlockFilterScope.empty }),
  );
  return {
    data,
    change: (
      block: DataPageDocument.GadgetBlock,
      scope = BlockFilterScope.empty,
    ) => {
      view.rerender(frame({ block, scope }));
    },
    settle: async (load: GadgetLoad) => {
      await act(async () => {
        second.resolve(load);
      });
    },
  };
}

it("keeps a number's title with its number", async () => {
  const test = _setup({
    block: _number({ column: "cases" }),
    first: _rows({ cases: 1200 }),
  });
  await screen.findByText("1,200");
  test.change(_number({ column: "deaths" }));
  expect(screen.getByText("Total cases")).toBeVisible();
  expect(screen.getByText("1,200")).toBeVisible();
  expect(screen.getByRole("region", { name: "Total cases" })).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await test.settle(_rows({ deaths: 34 }));
  expect(await screen.findByText("34")).toBeVisible();
  expect(screen.getByText("Total deaths")).toBeVisible();
  expect(screen.queryByText("1,200")).toBeNull();
  expect(test.data.load).toHaveBeenCalledTimes(2);
});

it("keeps a chart's title, axis and series with its rows", async ({
  onTestFinished,
}) => {
  const plotBounds = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 0, 320, 180));
  onTestFinished(() => {
    plotBounds.mockRestore();
  });
  const test = _setup({
    block: _chart({ measure: "cases", field: "county" }),
    first: _rows({ county: "Kern", cases: 1 }),
  });
  const chart = await screen.findByTestId("chart");
  test.change(_chart({ measure: "deaths", field: "district" }));
  expect(screen.getByText("cases by county")).toBeVisible();
  expect(chart).toHaveTextContent("county,cases");
  expect(chart).toHaveAttribute("data-axis", "county");
  expect(chart).toHaveAttribute(
    "data-series",
    JSON.stringify([{ key: "cases", renderAs: "bar" }]),
  );
  expect(chart).not.toHaveTextContent("deaths");
  await test.settle(_rows({ district: "North", deaths: 2 }));
  expect(await screen.findByText("deaths by district")).toBeVisible();
  expect(chart).toHaveTextContent("district,deaths");
  expect(chart).toHaveAttribute("data-axis", "district");
  expect(chart).toHaveAttribute(
    "data-series",
    JSON.stringify([{ key: "deaths", renderAs: "bar" }]),
  );
  expect(screen.getByTestId("chart")).not.toHaveTextContent("cases");
});

it("Map and title pairing. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  const ready: GadgetLoad = { status: "ready", result: { type: "map" } };
  const test = _setup({ block: _map(MAP_A), first: ready });
  await screen.findByText(MAP_A);
  test.change({ ..._map(MAP_B), name: "County clinics" });
  expect(screen.getByTestId("map")).toHaveTextContent(MAP_A);
  expect(test.data.getMapSource).not.toHaveBeenCalledWith(MAP_B);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(screen.queryByText("County clinics")).not.toBeInTheDocument();
  await test.settle(ready);
  const region = await screen.findByRole("region", { name: "County clinics" });
  expect(region).toContainElement(screen.getByText(MAP_B));
});

it("loads once when the settings and a filter change at once", async () => {
  const test = _setup({
    block: _number({ column: "cases" }),
    first: _rows({ cases: 1200 }),
  });
  await screen.findByText("1,200");
  test.change(_number({ column: "deaths" }), KERN);
  expect(screen.getByText("Total cases")).toBeVisible();
  expect(screen.getByText("1,200")).toBeVisible();
  expect(test.data.load).toHaveBeenCalledTimes(2);
  expect(vi.mocked(test.data.load).mock.calls[1]![1]).toEqual(KERN.applied);
  await test.settle(_rows({ deaths: 34 }));
  expect(await screen.findByText("34")).toBeVisible();
  expect(test.data.load).toHaveBeenCalledTimes(2);
});

it("shows no old number when the next load fails", async () => {
  const test = _setup({
    block: _number({ column: "cases" }),
    first: _rows({ cases: 1200 }),
  });
  await screen.findByText("1,200");
  test.change(_number({ column: "deaths" }));
  expect(screen.getByText("1,200")).toBeVisible();
  await test.settle({ status: "unavailable", reason: "failed" });
  expect(await screen.findByText("This couldn't load.")).toBeVisible();
  expect(screen.queryByText("1,200")).toBeNull();
});

it("shows a typed title at once", async () => {
  const test = _setup({
    block: _number({ column: "cases" }),
    first: _rows({ cases: 1200 }),
  });
  await screen.findByText("1,200");
  test.change(_number({ column: "deaths", name: "Outcomes" }));
  await waitFor(() => {
    return expect(screen.getByText("Outcomes")).toBeVisible();
  });
  expect(screen.getByText("1,200")).toBeVisible();
});

it("forgets the old drawing once it is gone", async () => {
  const test = _setup({
    block: _number({ column: "cases" }),
    first: _rows({ cases: 1200 }),
    mode: "edit",
  });
  await screen.findByText("1,200");
  test.change({
    ..._number({ column: "cases" }),
    settings: { query: { sql: "" } },
  });
  expect(screen.queryByText("Total cases")).toBeNull();
  expect(screen.getByRole("region", { name: "Number" })).toBeVisible();

  test.change(_number({ column: "deaths" }));
  expect(screen.getByRole("region", { name: "Total deaths" })).toBeVisible();
  expect(screen.queryByText("Total cases")).toBeNull();
  await test.settle(_rows({ deaths: 34 }));
  expect(await screen.findByText("34")).toBeVisible();
  expect(test.data.load).toHaveBeenCalledTimes(2);
});

it("does not load again when a filter is only renamed", async () => {
  const test = _setup({
    block: _number({ column: "cases" }),
    first: _rows({ cases: 1200 }),
  });
  await screen.findByText("1,200");
  test.change(_number({ column: "cases" }), KERN);
  await test.settle(_rows({ cases: 7 }));
  await screen.findByText("7");
  test.change(_number({ column: "cases" }), {
    ...KERN,
    applied: [{ ...KERN.applied[0]!, label: "Where" }],
  });
  expect(screen.getByText("7")).toBeVisible();
  expect(test.data.load).toHaveBeenCalledTimes(2);
});
