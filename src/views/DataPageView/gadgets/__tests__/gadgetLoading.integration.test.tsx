import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
/** Exercises display edits and loaded data through real gadget controls. */
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@/test-utils";
import { useGadgetResult } from "../data/useGadgetResult/useGadgetResult";
import { NumberGadgetWidget } from "../NumberGadget/NumberGadgetWidget/NumberGadgetWidget";
import { NumberUnitSettings } from "../NumberGadget/NumberUnitSettings";
import { QueryWrapper } from "./QueryWrapper";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { GadgetDataSource, GadgetLoad } from "../GadgetDataSource.types";
import type { ReactNode } from "react";

const identity = vi.hoisted(() => {
  return { actor: "actor-a" };
});
vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: { id: identity.actor } };
        },
      };
    },
  };
});

type Props = {
  sql: string;
  data: GadgetDataSource;
  valueColumn?: string;
};

const ready: GadgetLoad = {
  status: "ready",
  result: {
    type: "rows",
    rows: {
      ...QueryResult.makeEmpty(),
      columns: [{ name: "value", dataType: "double" }],
      data: [{ value: 42 }],
      numRows: 1,
    },
  },
};

function NumberEditor({ sql, data, valueColumn }: Props): ReactNode {
  const [display, setDisplay] = useState<NumberGadgetSettings>({
    query: { sql },
  });
  const settings = { ...display, query: { sql }, valueColumn };
  return (
    <>
      <NumberUnitSettings settings={settings} onChange={setDisplay} />
      <NumberGadgetWidget
        block={{ id: "b", type: "gadget", kind: "number", settings }}
        settings={settings}
        data={data}
        filters={[]}
        mode="edit"
      />
    </>
  );
}

function _source(load: GadgetDataSource["load"]): GadgetDataSource {
  return {
    key: "workspace",
    load,
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  };
}

beforeEach(() => {
  identity.actor = "actor-a";
});

it("loads the validated data payload used by its cache entry", async () => {
  const client = new QueryClient();
  const load = vi.fn<GadgetDataSource["load"]>().mockResolvedValue(ready);
  const data = _source(load);
  render(<NumberEditor sql="SELECT 42 AS value" data={data} />, {
    wrapper: ({ children }) => {
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    },
  });
  await screen.findByText("42");
  const payload = {
    kind: "number",
    isReady: true,
    loadRequest: { type: "rows", sql: "SELECT 42 AS value" },
    sources: { datasetIds: [], caseTypeIds: [], mapIds: [] },
  };
  expect(load.mock.calls[0]?.[0]).toEqual(payload);
  expect(client.getQueryCache().getAll()[0]?.queryKey[3]).toEqual(payload);
});

it("keeps one load through eight Unit changes and loads again when SQL changes", async () => {
  const load = vi.fn<GadgetDataSource["load"]>().mockResolvedValue(ready);
  const data = _source(load);
  const view = render(<NumberEditor sql="SELECT 42 AS value" data={data} />, {
    wrapper: QueryWrapper,
  });
  await screen.findByText("42");
  ["p", "pa", "pat", "pati", "patie", "patien", "patient", "patients"].forEach(
    (unit) => {
      fireEvent.change(screen.getByRole("textbox", { name: "Unit" }), {
        target: { value: unit },
      });
    },
  );
  await waitFor(() => {
    return expect(screen.getByText("patients").parentElement).toHaveTextContent(
      "42 patients",
    );
  });
  expect(load).toHaveBeenCalledTimes(1);
  view.rerender(<NumberEditor sql="SELECT 43 AS value" data={data} />);
  await waitFor(() => {
    return expect(load).toHaveBeenCalledTimes(2);
  });
});

it.each([
  {
    kind: "chart",
    settings: {
      query: { sql: "SELECT 42 AS value" },
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "bar",
          layout: "group",
          withLegend: false,
          series: [{ key: "value", renderAs: "bar" }],
        },
      },
    },
    changes: [
      {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "bar",
          layout: "group",
          withLegend: false,
          series: [{ key: "value", renderAs: "bar", label: "Cases" }],
        },
      },
      {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "bar",
          layout: "group",
          withLegend: true,
          series: [{ key: "value", renderAs: "bar", color: "#123456" }],
        },
      },
    ],
  },
  {
    kind: "map",
    settings: {
      mapId: "00000000-0000-4000-8000-000000000001",
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
    changes: [{ showLegend: false }, { isInteractive: false }],
  },
] satisfies Array<{
  kind: string;
  settings: DataPageDocument.GadgetBlock["settings"];
  changes: Array<DataPageDocument.GadgetBlock["settings"]>;
}>)(
  "keeps $kind data loaded through presentation edits",
  async ({ kind, settings, changes }) => {
    const load = vi.fn<GadgetDataSource["load"]>().mockResolvedValue(ready);
    const data = _source(load);
    const block: DataPageDocument.GadgetBlock = {
      id: "b",
      type: "gadget",
      kind,
      settings,
    };
    const hook = renderHook(
      ({ current }) => {
        return useGadgetResult({
          block: current,
          data,
          filters: [],
          isReady: true,
        });
      },
      { initialProps: { current: block }, wrapper: QueryWrapper },
    );
    await waitFor(() => {
      return expect(hook.result.current.load).toEqual(ready);
    });
    changes.forEach((change) => {
      hook.rerender({
        current: {
          ...block,
          settings:
            kind === "chart"
              ? { ...settings, columns: change }
              : { ...settings, ...change },
        },
      });
    });
    expect(load).toHaveBeenCalledTimes(1);
    expect(hook.result.current.isPlaceholderData).toBe(false);
  },
);

it("loads a newly selected map while retaining the old result as a placeholder", async () => {
  const load = vi
    .fn<GadgetDataSource["load"]>()
    .mockResolvedValueOnce(ready)
    .mockImplementation(() => {
      return new Promise(() => {});
    });
  const data = _source(load);
  const block: DataPageDocument.GadgetBlock = {
    id: "b",
    type: "gadget",
    kind: "map",
    settings: {
      mapId: "00000000-0000-4000-8000-000000000001",
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };
  const hook = renderHook(
    ({ current }) => {
      return useGadgetResult({
        block: current,
        data,
        filters: [],
        isReady: true,
      });
    },
    { initialProps: { current: block }, wrapper: QueryWrapper },
  );
  await waitFor(() => {
    return expect(hook.result.current.load).toEqual(ready);
  });
  hook.rerender({
    current: {
      ...block,
      settings: {
        mapId: "00000000-0000-4000-8000-000000000002",
        view: { type: "saved" },
        showLegend: true,
        isInteractive: true,
      },
    },
  });
  expect(load).toHaveBeenCalledTimes(2);
  expect(hook.result.current.load).toEqual(ready);
  expect(hook.result.current.isPlaceholderData).toBe(true);
});

it.each([
  {
    outcome: "a value",
    sql: "SELECT 7 AS new_value",
    row: { new_value: 7 },
    text: "7",
  },
  {
    outcome: "no value",
    sql: "SELECT CAST(NULL AS DOUBLE) AS new_value",
    row: { new_value: null },
    text: "No value",
  },
])(
  "waits for the new value column before reporting $outcome",
  async ({ sql, row, text }) => {
    const pending = Promise.withResolvers<GadgetLoad>();
    const load = vi
      .fn<GadgetDataSource["load"]>()
      .mockResolvedValueOnce(ready)
      .mockReturnValueOnce(pending.promise);
    const data = _source(load);
    const view = render(
      <NumberEditor sql="SELECT 42 AS value" data={data} valueColumn="value" />,
      { wrapper: QueryWrapper },
    );
    await screen.findByText("42");
    view.rerender(
      <NumberEditor sql={sql} data={data} valueColumn="new_value" />,
    );
    await waitFor(() => {
      return expect(load).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByText("No value")).toBeNull();
    await act(async () => {
      pending.resolve({
        status: "ready",
        result: {
          type: "rows",
          rows: {
            ...QueryResult.makeEmpty(),
            columns: Object.keys(row).map((name) => {
              return {
                name,
                dataType: "double",
              };
            }),
            data: [row],
            numRows: 1,
          },
        },
      });
    });
    expect(await screen.findByText(text)).toBeTruthy();
  },
);
