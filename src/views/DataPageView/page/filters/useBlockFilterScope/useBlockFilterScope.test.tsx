import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { act, renderHook, waitFor } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { useBlockFilterScope } from "./useBlockFilterScope";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetLoad } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

const logError = vi.hoisted(() => {
  return vi.fn();
});
vi.mock("@/utils/Logger", () => {
  return { Logger: { error: logError } };
});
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

const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";
const COUNTY: DataPageDocument.Filter = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};
const KERN = { county: { in: ["Kern"] } };
const NO_CHOICES = {};
const FILTERS = [COUNTY];
const FIELDS = { datasets: { [A]: ["county", "n"] }, caseTypes: {} };

function _rows(columnNames: readonly string[]): GadgetLoad {
  return {
    status: "ready",
    result: {
      type: "rows",
      rows: {
        ...QueryResult.makeEmpty(),
        columns: columnNames.map((name) => {
          return { name, dataType: "varchar" };
        }),
        data: [{}],
        numRows: 1,
      },
    },
  };
}

function _chart({
  sql,
  columns = {
    keyedBy: "columnName",
    vizConfig: { vizType: "table" },
  },
}: {
  sql: string;
  columns?: DataPageDocument.GadgetBlock["settings"];
}): DataPageDocument.GadgetBlock {
  return {
    id: "block",
    type: "gadget",
    kind: "chart",
    settings: { query: { sql }, columns },
  };
}

const PLAIN = _chart({ sql: `SELECT count(*) AS n FROM "${A}"` });
const UNREADABLE = _chart({
  sql: `SELECT "county", count(*) AS n FROM "${A}" GROUP BY ALL`,
});

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
});
function wrapper({ children }: { children: ReactNode }): ReactNode {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function _render(options: {
  block: DataPageDocument.GadgetBlock;
  choices?: Record<string, { in: string[] }>;
  load?: () => Promise<GadgetLoad>;
}) {
  const { block, choices = KERN, load = vi.fn() } = options;
  const data = makeStubDataSource({ load });
  vi.mocked(data.getFields).mockResolvedValue(FIELDS);
  const hook = renderHook(
    (props: {
      block: DataPageDocument.GadgetBlock;
      choices: Record<string, { in: string[] }>;
    }) => {
      return useBlockFilterScope({ ...props, data, filters: FILTERS });
    },
    { initialProps: { block, choices }, wrapper },
  );
  return { data, hook };
}

it("reads no fields while no filter is in use", () => {
  const { data, hook } = _render({ block: PLAIN, choices: NO_CHOICES });
  expect(hook.result.current.scope).toBe(BlockFilterScope.empty);
  expect(hook.result.current.isLoading).toBe(false);
  expect(data.getFields).not.toHaveBeenCalled();
  expect(data.load).not.toHaveBeenCalled();
});

it("waits for the fields and then follows the filter", async () => {
  const { data, hook } = _render({ block: PLAIN });
  expect(hook.result.current.isLoading).toBe(true);
  await waitFor(() => {
    return expect(hook.result.current.isLoading).toBe(false);
  });
  expect(hook.result.current.scope.applied).toEqual([
    {
      filterId: "county",
      label: "County",
      target: { datasetId: A, columnName: "county" },
      test: { in: ["Kern"] },
    },
  ]);
  expect(data.load).not.toHaveBeenCalled();
});

it("matches a chart that cannot be read to its result, once", async () => {
  const load = vi.fn().mockResolvedValue(_rows(["county", "n"]));
  const { data, hook } = _render({ block: UNREADABLE, load });
  await waitFor(() => {
    return expect(hook.result.current.scope.applied).toHaveLength(1);
  });
  hook.rerender({ block: UNREADABLE, choices: { county: { in: ["Inyo"] } } });
  expect(data.load).toHaveBeenCalledTimes(1);
  expect(data.load).toHaveBeenCalledWith(expect.anything(), []);
  expect(UNREADABLE.settings).toEqual(
    _chart({ sql: `SELECT "county", count(*) AS n FROM "${A}" GROUP BY ALL` })
      .settings,
  );
});

it("does not follow a field that its stored columns still name", async () => {
  const sql = `SELECT "n" FROM "${A}" GROUP BY ALL`;
  const block = _chart({
    sql,
    columns: {
      keyedBy: "columnId",
      vizConfig: { vizType: "table" },
      registry: {
        version: 1,
        scopeKey: "block",
        sqlKey: "SELECT county FROM earlier",
        columns: [
          {
            id: "00000000-0000-4000-8000-000000000009",
            name: "county",
            dataType: "varchar",
          },
        ],
      },
    },
  });
  const load = vi.fn().mockResolvedValue(_rows(["n"]));
  const { hook } = _render({ block, load });
  await waitFor(() => {
    return expect(hook.result.current.isLoading).toBe(false);
  });
  expect(hook.result.current.scope.applied).toEqual([]);
  expect(hook.result.current.scope.skipped).toHaveLength(1);
});

it("keeps the scope that was there while new fields load", async () => {
  const { data, hook } = _render({ block: PLAIN });
  await waitFor(() => {
    return expect(hook.result.current.isLoading).toBe(false);
  });
  const before = hook.result.current.scope;
  vi.mocked(data.getFields).mockReturnValue(new Promise(() => {}));
  hook.rerender({
    block: _chart({
      sql: `SELECT count(*) AS n FROM "${A}" JOIN "${B}" ON true`,
    }),
    choices: KERN,
  });
  expect(hook.result.current.isLoading).toBe(true);
  expect(hook.result.current.scope).toBe(before);
});

it("says when the fields cannot be read", async () => {
  const data = makeStubDataSource({ load: vi.fn() });
  vi.mocked(data.getFields).mockRejectedValue(new Error("offline"));
  const hook = renderHook(
    () => {
      return useBlockFilterScope({
        block: PLAIN,
        data,
        filters: FILTERS,
        choices: KERN,
      });
    },
    { wrapper },
  );
  await waitFor(() => {
    return expect(hook.result.current.hasFailed).toBe(true);
  });
});

const STALE_COUNTY = _chart({
  sql: `SELECT "n" FROM "${A}" GROUP BY ALL`,
  columns: {
    keyedBy: "columnId",
    vizConfig: { vizType: "table" },
    registry: {
      version: 1,
      scopeKey: "block",
      sqlKey: "SELECT county FROM earlier",
      columns: [
        {
          id: "00000000-0000-4000-8000-000000000009",
          name: "county",
          dataType: "varchar",
        },
      ],
    },
  },
});

it("keeps a chart whose saved drawing is incomplete from breaking", async () => {
  const block = _chart({
    sql: `SELECT "county" FROM "${A}" GROUP BY ALL`,
    columns: {
      keyedBy: "columnName",
      vizConfig: { vizType: "bar" },
    },
  });
  const load = vi.fn().mockResolvedValue(_rows(["county"]));
  const { hook } = _render({ block, load });
  await waitFor(() => {
    return expect(logError).toHaveBeenCalled();
  });
  await waitFor(() => {
    return expect(hook.result.current.isLoading).toBe(false);
  });
  expect(hook.result.current.scope.applied).toEqual([]);
});

it.each<GadgetLoad>([
  { status: "empty" },
  { status: "unavailable", reason: "failed" },
])(
  "follows nothing while a chart it cannot read has no rows: $status",
  async (result) => {
    const load = vi.fn().mockResolvedValue(result);
    const { hook, data } = _render({ block: STALE_COUNTY, load });
    await waitFor(() => {
      return expect(data.load).toHaveBeenCalled();
    });
    await waitFor(() => {
      return expect(hook.result.current.isLoading).toBe(false);
    });
    expect(hook.result.current.scope).toEqual(BlockFilterScope.empty);
  },
);

it("reads no fields for a map, and still says it follows nothing", () => {
  const map: DataPageDocument.GadgetBlock = {
    id: "map",
    type: "gadget",
    kind: "map",
    settings: {
      mapId: A,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };
  const { hook, data } = _render({ block: map });
  expect(data.getFields).not.toHaveBeenCalled();
  expect(hook.result.current.isLoading).toBe(false);
  expect(hook.result.current.hasFailed).toBe(false);
  expect(hook.result.current.scope.skipped).toEqual([
    { filterId: "county", label: "County", reason: "not_supported" },
  ]);
});

it("reads the fields again when asked to try again", async () => {
  const { hook, data } = _render({ block: PLAIN });
  await waitFor(() => {
    return expect(hook.result.current.scope.applied).toHaveLength(1);
  });
  vi.mocked(data.getFields).mockResolvedValue({
    datasets: { [A]: [] },
    caseTypes: {},
  });
  act(() => {
    hook.result.current.retry();
  });
  await waitFor(() => {
    return expect(hook.result.current.scope.applied).toEqual([]);
  });
});

it("reads nothing when tried again while no filter is in use", () => {
  const { hook, data } = _render({ block: PLAIN, choices: NO_CHOICES });
  act(() => {
    hook.result.current.retry();
  });
  expect(data.getFields).not.toHaveBeenCalled();
});
