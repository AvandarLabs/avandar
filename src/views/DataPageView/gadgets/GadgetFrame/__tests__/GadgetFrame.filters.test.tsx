/** A frame names a choice only beside the numbers of that choice. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { act, fireEvent, render, screen } from "@/test-utils";
import { makeStubDataSource } from "../../data/makeStubDataSource.testUtils";
import { GadgetFrame } from "../GadgetFrame";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetLoad } from "../../GadgetDataSource.types";
import type { ReactNode } from "react";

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
vi.mock(
  "@/components/VisualizationContainer/VisualizationContainer",
  () => {
    return {
      VisualizationContainer: () => {
        return <div data-testid="chart" />;
      },
    };
  },
);

const KERN: BlockFilterScope = {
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

function _rows(rows: Array<Record<string, unknown>>): GadgetLoad {
  return {
    status: "ready",
    result: {
      type: "rows",
      rows: {
        ...QueryResult.makeEmpty(),
        columns: [
          { name: "day", dataType: "date" },
          { name: "cases", dataType: "double" },
        ],
        data: rows,
        numRows: rows.length,
      },
    },
  };
}

const NUMBER: DataPageDocument.GadgetBlock = {
  id: "number",
  type: "gadget",
  kind: "number",
  settings: {
    query: { sql: "SELECT sum(cases) AS cases" },
    valueColumn: "cases",
  },
};
const CHART: DataPageDocument.GadgetBlock = {
  id: "chart",
  type: "gadget",
  kind: "chart",
  settings: {
    query: { sql: "SELECT day, cases" },
    columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
  },
};

/** Draws a frame whose filtered load is held until the test settles it. */
function _setup({
  block,
  mode,
  onChoose,
}: {
  block: DataPageDocument.GadgetBlock;
  mode: "edit" | "read";
  onChoose?: () => void;
}) {
  const filtered = Promise.withResolvers<GadgetLoad>();
  const data = makeStubDataSource({ load: vi.fn() });
  vi.mocked(data.load)
    .mockResolvedValueOnce(_rows([{ day: "2020-05-01", cases: 1200 }]))
    .mockReturnValue(filtered.promise);
  const client = new QueryClient();
  const frame = (scope: BlockFilterScope): ReactNode => {
    return (
      <QueryClientProvider client={client}>
        <GadgetFrame
          block={block}
          data={data}
          mode={mode}
          scope={scope}
          onChoose={onChoose}
        />
      </QueryClientProvider>
    );
  };
  const view = render(frame(BlockFilterScope.empty));
  return {
    filter: () => {
      view.rerender(frame(KERN));
    },
    settle: async (load: GadgetLoad) => {
      await act(async () => {
        filtered.resolve(load);
      });
    },
  };
}

it.each([
  { mode: "edit", block: NUMBER, before: "1,200", after: "Kern" },
  { mode: "read", block: NUMBER, before: "1,200", after: "Kern" },
  {
    mode: "edit",
    block: CHART,
    before: "May 1, 2020",
    after: "May 2, 2020, Kern",
  },
  {
    mode: "read",
    block: CHART,
    before: "May 1, 2020",
    after: "May 2, 2020, Kern",
  },
] as const)(
  "names Kern with Kern's $block.kind and no sooner, in $mode mode",
  async ({ mode, block, before, after }) => {
    const test = _setup({ block, mode });
    await screen.findByText(before);
    test.filter();
    expect(screen.queryByText(/Kern/)).toBeNull();
    await test.settle(_rows([{ day: "2020-05-02", cases: 7 }]));
    expect(await screen.findByText(after)).toBeVisible();
  },
);

it.each([
  { what: "no rows", load: { status: "empty" } as const },
  { what: "a sum of no rows", load: _rows([{ day: null, cases: null }]) },
])("says there is nothing for the choice, after $what", async ({ load }) => {
  const onChoose = vi.fn();
  const test = _setup({ block: NUMBER, mode: "read", onChoose });
  await screen.findByText("1,200");
  test.filter();
  expect(screen.queryByText("Nothing for Kern.")).toBeNull();
  await test.settle(load);
  expect(await screen.findByText("Nothing for Kern.")).toBeVisible();
  expect(screen.queryByText("Kern")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Clear County" }));
  expect(onChoose).toHaveBeenCalledWith("county", undefined);
});

it("offers no way to clear where nothing can be chosen", async () => {
  const test = _setup({ block: NUMBER, mode: "edit" });
  await screen.findByText("1,200");
  test.filter();
  await test.settle({ status: "empty" });
  expect(await screen.findByText("Nothing for Kern.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Clear County" })).toBeNull();
});
