/** Exercises the filter bar of an open page, with its real editor. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import {
  countUnfollowedBlocks,
  PageFilterBar,
} from "@/views/DataPageView/page/filters/PageFilterBar/PageFilterBar";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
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
      return [];
    },
  };
});

const COUNTY_ALL: DataPageDocument.Filter = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};

function _chart(id: string, datasetId: string): DataPageDocument.GadgetBlock {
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

let editor: Editor;
afterEach(() => {
  editor?.destroy();
  vi.resetAllMocks();
});

function _renderPageWithFilterBar({
  filters,
  isReadOnly = false,
}: {
  filters: DataPageDocument.Filter[];
  isReadOnly?: boolean;
}): Editor {
  source.getFields.mockResolvedValue({
    datasets: { [A]: ["county"], [B]: ["district"] },
    caseTypes: {},
  });
  source.getFieldValues.mockResolvedValue({
    values: ["Alpine", "Kern"],
    hasMore: false,
  });
  const widgetHosts = createWidgetHostRegistry();
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: createDataPageExtensions({
      widgetHosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
    content: DataPageEditorAdapter.toEditor({
      ...DataPageDocument.makeEmpty(),
      filters,
      blocks: [_chart("chartA", A), _chart("chartB", B)],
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
        <PageFilterBar />
      </DataPageEditorSessionContext.Provider>
    </QueryClientProvider>,
  );
  return editor;
}

it("is one undo step for one choice", async () => {
  _renderPageWithFilterBar({ filters: [COUNTY_ALL] });
  await waitFor(() => {
    return expect(source.getFields).toHaveBeenCalled();
  });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
  expect(editor.state.doc.attrs.filters[0].defaults).toEqual(["Kern"]);
  expect(screen.getByRole("status")).toHaveTextContent(
    "County is Kern. 1 block did not change.",
  );
  act(() => {
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.filters).toEqual([COUNTY_ALL]);
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
});

it("is one undo step for a typed word", async () => {
  const text = { ...COUNTY_ALL, mode: "contains", default: "" } as const;
  _renderPageWithFilterBar({ filters: [text] });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  const input = await screen.findByRole("textbox", { name: "Contains" });
  fireEvent.change(input, { target: { value: "fev" } });
  await waitFor(() => {
    return expect(editor.state.doc.attrs.filters[0].default).toBe("fev");
  });
  fireEvent.change(input, { target: { value: "fever" } });
  await waitFor(() => {
    return expect(editor.state.doc.attrs.filters[0].default).toBe("fever");
  });
  act(() => {
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.filters).toEqual([text]);
});

it("clears every filter in use in one undo step", async () => {
  const chosen = { ...COUNTY_ALL, defaults: ["Kern"] };
  _renderPageWithFilterBar({
    filters: [chosen, { ...chosen, id: "other", label: "Other" }],
  });
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(
    editor.state.doc.attrs.filters.map(
      (filter: { defaults: string[] }) => {
        return filter.defaults;
      },
    ),
  ).toEqual([[], []]);
  act(() => {
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.filters[1].defaults).toEqual(["Kern"]);
});

it.each([true, false])(
  "offers changes only while the page can be edited: read only %s",
  async (isReadOnly) => {
      _renderPageWithFilterBar({
      filters: [{ ...COUNTY_ALL, defaults: ["Kern"] }],
      isReadOnly,
    });
    expect(
      screen.getByRole("group", { name: "Page filters" }),
    ).toHaveTextContent("County, Kern");
    expect(screen.queryByRole("button", { name: "Add page filter" }) === null)
      .toBe(isReadOnly);
    expect(screen.queryByRole("button", { name: "Clear filters" }) === null)
      .toBe(isReadOnly);
    fireEvent.click(screen.getByText("Kern"));
    if (isReadOnly) {
      expect(screen.queryByRole("option")).toBeNull();
    } else {
      expect(
        await screen.findByRole("option", { name: "Kern" }),
      ).toBeInTheDocument();
    }
  },
);

it("counts the blocks that cannot follow one filter", () => {
  expect(
    countUnfollowedBlocks({
      document: {
        ...DataPageDocument.makeEmpty(),
        filters: [COUNTY_ALL],
        blocks: [_chart("chartA", A), _chart("chartB", B)],
      },
      fields: {
        datasets: { [A]: ["county"], [B]: ["district"] },
        caseTypes: {},
      },
      choices: { county: { in: ["Kern"] } },
      filterId: "county",
    }),
  ).toBe(1);
});
