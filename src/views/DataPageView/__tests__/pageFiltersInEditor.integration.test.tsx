/** Exercises page filters reaching the gadgets of an open page. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";

const source = vi.hoisted(() => {
  return {
    key: "editor",
    load: vi.fn(),
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  };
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
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});
vi.mock(
  "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource",
  () => {
    return {
      createLiveGadgetDataSource: (): GadgetDataSource => {
        return source;
      },
    };
  },
);
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return [
        {
          id: "00000000-0000-4000-8000-000000000002",
          name: "Hospital beds",
          columns: [{ name: "County", detectedDataType: "VARCHAR" }],
        },
      ];
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", () => {
  return {
    GadgetViews: {
      all: [],
      get: () => {
        return {
          defaultHeight: 120,
          label: { id: "Chart" },
          drawing: {
            type: "data",
            renderWidget: ({ block }: { block: { id: string } }) => {
              return <div>Drawing {block.id}</div>;
            },
            renderSettings: () => {
              return null;
            },
          },
        };
      },
    },
  };
});

const COUNTY = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
} satisfies DataPageDocument.Filter;

let editor: Editor;
afterEach(() => {
  editor?.destroy();
  vi.resetAllMocks();
});

const READY = {
  status: "ready",
  result: {
    type: "rows",
    rows: {
      ...QueryResult.makeEmpty(),
      columns: [{ name: "county", dataType: "varchar" }],
      data: [{}],
      numRows: 1,
    },
  },
} as const;
const FAILED = { status: "unavailable", reason: "failed" } as const;
const FIELDS = {
  datasets: { [A]: ["county"], [B]: ["district"] },
  caseTypes: {},
};

function _choose(defaults: string[]): void {
  act(() => {
    setDataPageAttribute(editor, {
      name: "filters",
      value: [{ ...COUNTY, defaults }],
    });
  });
}

function _unfilteredLoadsOf(datasetId: string) {
  return _loadsOf(datasetId).filter(([, filters]) => {
    return filters.length === 0;
  });
}

function _chart({
  id,
  datasetId,
}: {
  id: string;
  datasetId: string;
}): DataPageDocument.GadgetBlock {
  return {
    id,
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql: `SELECT count(*) AS n FROM "${datasetId}"` },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
  };
}

function _setup(
  blocks = [
    _chart({ id: "chartA", datasetId: A }),
    _chart({ id: "chartB", datasetId: B }),
  ],
  { isReadOnly = false } = {},
): void {
  const widgetHosts = createWidgetHostRegistry();
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({
    element,
    extensions: createDataPageExtensions({
      widgetHosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
    content: DataPageEditorAdapter.toEditor({
      ...DataPageDocument.makeEmpty(),
      filters: [COUNTY],
      blocks: [{ id: "text", type: "paragraph", content: [] }, ...blocks],
    }),
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <DataPageEditorSessionContext.Provider
        value={{ editor, widgetHosts, isReadOnly } as DataPageEditorSession}
      >
        <WidgetHostLayer />
      </DataPageEditorSessionContext.Provider>
    </QueryClientProvider>,
  );
}

function _loadsOf(datasetId: string) {
  return source.load.mock.calls.filter(([request]) => {
    return request.sources.datasetIds[0] === datasetId;
  });
}

it("reloads only the chart that has the chosen field", async () => {
  source.load.mockResolvedValue({ status: "ready", result: { type: "map" } });
  source.getFields.mockResolvedValue({
    datasets: { [A]: ["county"], [B]: ["district"] },
    caseTypes: {},
  });
  _setup();
  await screen.findByText("Drawing chartB");
  await screen.findByText("Drawing chartA");
  expect(source.load).toHaveBeenCalledTimes(2);
  expect(source.getFields).not.toHaveBeenCalled();

  act(() => {
    setDataPageAttribute(editor, {
      name: "filters",
      value: [{ ...COUNTY, defaults: ["Kern"] }],
    });
  });
  await waitFor(() => {
    return expect(_loadsOf(A)).toHaveLength(2);
  });
  expect(_loadsOf(A)[1]![1]).toMatchObject([{ test: { in: ["Kern"] } }]);
  await waitFor(() => {
    return expect(source.getFields).toHaveBeenCalledTimes(2);
  });
  expect(_loadsOf(B)).toHaveLength(1);

  act(() => {
    editor.commands.insertContentAt(1, "Hello");
  });
  expect(source.load).toHaveBeenCalledTimes(3);
});

const PLAIN_SQL = `SELECT count(*) AS n FROM "${A}"`;
const UNREADABLE_SQL = `SELECT "county", count(*) FROM "${A}" GROUP BY ALL`;

it.each([
  { outcome: "a failure", sql: PLAIN_SQL, first: FAILED },
  { outcome: "a failure", sql: UNREADABLE_SQL, first: FAILED },
  { outcome: "a result", sql: PLAIN_SQL, first: READY },
])(
  "loads again instead of bringing back $outcome: $sql",
  async ({ sql, first }) => {
    const chart = _chart({ id: "chartA", datasetId: A });
    source.load.mockResolvedValueOnce(first).mockResolvedValue(READY);
    source.getFields.mockResolvedValue(FIELDS);
    _setup([
      { ...chart, settings: { ...(chart.settings as object), query: { sql } } },
    ]);
    await waitFor(() => {
      return expect(source.load).toHaveBeenCalledTimes(1);
    });
    await screen.findByText(
      first === FAILED ? "This couldn't load." : "Drawing chartA",
    );

    _choose(["Kern"]);
    await waitFor(() => {
      return expect(source.getFields).toHaveBeenCalled();
    });
    // The filtered numbers are on screen before the filter is cleared.
    await waitFor(() => {
      expect(screen.getByRole("region")).not.toHaveAttribute("aria-busy");
      expect(source.load.mock.lastCall![1]).toHaveLength(1);
    });
    await screen.findByText("Drawing chartA");
    _choose([]);

    await waitFor(() => {
      return expect(_unfilteredLoadsOf(A)).toHaveLength(2);
    });
    expect(await screen.findByText("Drawing chartA")).toBeVisible();
  },
);

it("says it could not load when fields cannot be read, and tries again", async () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockRejectedValueOnce(new Error("offline"));
  source.getFields.mockResolvedValue(FIELDS);
  _setup([_chart({ id: "chartA", datasetId: A })]);
  await screen.findByText("Drawing chartA");

  _choose(["Kern"]);
  expect(await screen.findByText("This couldn't load.")).toBeVisible();
  expect(screen.queryByText("Drawing chartA")).toBeNull();
  expect(source.load).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Drawing chartA")).toBeVisible();
  expect(source.load).toHaveBeenCalledTimes(2);
  expect(source.load.mock.calls[1]![1]).toMatchObject([
    { test: { in: ["Kern"] } },
  ]);
});

it("reads the fields again when a filtered number is tried again", async () => {
  source.load
    .mockResolvedValueOnce(READY)
    .mockResolvedValueOnce(FAILED)
    .mockResolvedValue(READY);
  source.getFields
    .mockResolvedValueOnce(FIELDS)
    .mockResolvedValue({ datasets: { [A]: [] }, caseTypes: {} });
  _setup([_chart({ id: "chartA", datasetId: A })]);
  await screen.findByText("Drawing chartA");
  _choose(["Kern"]);
  await screen.findByText("This couldn't load.");

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  await waitFor(() => {
    return expect(source.getFields).toHaveBeenCalledTimes(2);
  });
  expect(await screen.findByText("Drawing chartA")).toBeVisible();
  expect(source.load.mock.lastCall![1]).toEqual([]);
});

it("keeps a block's own choice with that block, not with the page", async () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue(FIELDS);
  source.getFieldValues.mockResolvedValue({
    values: ["Alpine", "Kern"],
    hasMore: false,
  });
  _setup([
    {
      ..._chart({ id: "chartA", datasetId: A }),
      ownFilters: [{ ...COUNTY, id: "own", defaults: ["Kern"] }],
    },
  ]);
  fireEvent.click(await screen.findByRole("button", { name: "County, Kern" }));
  fireEvent.click(await screen.findByRole("option", { name: "Alpine" }));
  await waitFor(() => {
    expect(editor.state.doc.lastChild!.attrs.ownFilters).toMatchObject([
      { defaults: ["Kern", "Alpine"] },
    ]);
  });
  expect(editor.state.doc.attrs.filters).toEqual([COUNTY]);
});

it("makes other data follow a filter in one undo step", async () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue({
    datasets: { [A]: ["county"], [B]: ["County"] },
    caseTypes: {},
  });
  _setup([_chart({ id: "chartB", datasetId: B })]);
  _choose(["Kern"]);
  fireEvent.click(
    await screen.findByRole("button", { name: "Filter this too" }),
  );
  expect(editor.state.doc.attrs.filters[0].targets).toEqual([
    ...COUNTY.targets,
    { datasetId: B, columnName: "County" },
  ]);
  act(() => {
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.filters[0]).toEqual({
    ...COUNTY,
    defaults: ["Kern"],
  });
});

it("gives a copied block's own filter an id and a choice of its own", () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue(FIELDS);
  source.getFieldValues.mockResolvedValue({ values: [], hasMore: false });
  _setup([
    {
      ..._chart({ id: "chartA", datasetId: A }),
      ownFilters: [{ ...COUNTY, id: "own", defaults: ["Kern"] }],
    },
  ]);
  act(() => {
    editor.commands.insertContentAt(
      editor.state.doc.content.size,
      editor.getJSON().content!.at(-1)!,
    );
  });
  const copied = DataPageEditorAdapter.fromEditor(editor.getJSON());
  expect(DataPageDocument.getStorageProblems(copied)).toEqual([]);
  expect(Object.keys(FilterChoices.fromDocument(copied))).toHaveLength(2);
});

it("opens nothing from a block's own chip on a page that cannot be edited", async () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue(FIELDS);
  _setup(
    [
      {
        ..._chart({ id: "chartA", datasetId: A }),
        ownFilters: [{ ...COUNTY, id: "own", defaults: ["Kern"] }],
      },
    ],
    { isReadOnly: true },
  );
  fireEvent.click(await screen.findByText("Kern"));
  expect(screen.queryByRole("option")).toBeNull();
  expect(screen.queryByRole("button", { name: /County/ })).toBeNull();
});
