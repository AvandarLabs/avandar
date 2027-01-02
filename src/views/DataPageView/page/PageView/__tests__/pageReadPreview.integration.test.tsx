import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NodeSelection } from "@tiptap/pm/state";
import { Editor, EditorContent } from "@tiptap/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { DataPageEditorSessionContext } from "../../DataPageEditorSession";
import { PageViewArea } from "../PageViewArea";
import { PageViewProvider } from "../PageViewContext";
import { PageViewSwitch } from "../PageViewSwitch";
import type { DataPageEditorSession } from "../../DataPageEditorSession";

const reloadLatestVersion = vi.hoisted(() => {
  return vi.fn().mockResolvedValue("no_connection");
});
vi.mock("@/lib/offline/reloadLatestVersion/reloadLatestVersion", () => {
  return {
    reloadLatestVersion,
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
vi.mock("@/views/DataPageView/gadgets/data/useLiveGadgetDataSource", () => {
  return {
    useLiveGadgetDataSource: () => {
      return {};
    },
  };
});

beforeAll(async () => {
  // Evaluate the reader's modules before starting the DOM assertion timeout.
  await import("../PageReaderView/PageReaderView");
});

let editor: Editor | undefined;
afterEach(() => {
  act(() => {
    editor?.destroy();
  });
  vi.restoreAllMocks();
});

function _renderPage(options: Partial<DataPageDocument.T> = {}): Editor {
  const widgetHosts = createWidgetHostRegistry();
  const page: DataPageDocument.T = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Results" },
    ...options,
  };
  editor = new Editor({
    extensions: createDataPageExtensions({
      widgetHosts,
      interactions: createPageInteractions(),
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
    content: DataPageEditorAdapter.toEditor(page),
  });
  const current = editor;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DataPageEditorSessionContext.Provider
        value={{ editor: current, widgetHosts } as DataPageEditorSession}
      >
        <PageViewProvider>
          <PageViewSwitch />
          <div data-page-scroll>
            <PageViewArea>
              <EditorContent editor={current} />
            </PageViewArea>
          </div>
        </PageViewProvider>
      </DataPageEditorSessionContext.Provider>
    </QueryClientProvider>,
  );
  return current;
}

const CLEARED_LIST: DataPageDocument.Block = {
  type: "list",
  id: "list",
  list: { ordered: false, items: [{ content: [] }] },
};
const OMITTED_TEXT = {
  type: "paragraph",
  id: "omitted-text",
  content: [],
  hint: "Add a summary",
} satisfies DataPageDocument.CellBlock;
const UNKNOWN: DataPageDocument.Block = {
  type: "unknown",
  raw: { type: "future", id: "future" },
};

it("offers to select an omitted list entry even when a cleared entry survives", async () => {
  const current = _renderPage({
    blocks: [
      {
        ...CLEARED_LIST,
        list: {
          ordered: false,
          items: [{ content: [], hint: "Write" }, { content: [] }],
        },
      },
    ],
  });
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Show the first" }),
  );
  await waitFor(() => {
    expect(current.state.selection).toBeInstanceOf(NodeSelection);
    expect((current.state.selection as NodeSelection).node.attrs.id).toBe(
      "list",
    );
  });
  expect(screen.getByRole("radio", { name: "Edit" })).toBeChecked();
});

it("does not warn about a cleared list entry", async () => {
  _renderPage({ blocks: [CLEARED_LIST] });
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  await screen.findByText(/What readers see\./);
  expect(
    screen.queryByRole("button", { name: "Show the first" }),
  ).not.toBeInTheDocument();
});

it("says when there is nothing to read yet", async () => {
  _renderPage({ blocks: [] });
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  expect(
    await screen.findByText(/There is nothing to read yet\./),
  ).toBeVisible();
});

it("restores the visible block inside the phone scroller and back", async () => {
  _renderPage({ blocks: [CLEARED_LIST] });
  const scroll = vi
    .spyOn(HTMLElement.prototype, "scrollBy")
    .mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const isTile = this.hasAttribute("data-tile-id");
      const phone = this.closest("[data-phone-view-scroll]") !== null;
      const top = isTile ? (phone ? 200 : 160) : 100;
      return { top, bottom: top + (isTile ? 40 : 0) } as DOMRect;
    },
  );
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  await screen.findByText(/What readers see\./);
  document.querySelector<HTMLElement>("[data-page-scroll]")!.scrollTop = 10;
  fireEvent.click(screen.getByRole("radio", { name: "Phone" }));
  const phone = await screen.findByRole("region", { name: "Phone view" });
  await waitFor(() => {
    expect(scroll.mock.contexts).toContain(phone);
    expect(scroll).toHaveBeenCalledWith({ top: 40 });
  });
  scroll.mockClear();
  phone.scrollTop = 40;
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  await waitFor(() => {
    return expect(scroll).toHaveBeenCalledWith({ top: -40 });
  });
});

it("offers offline-aware recovery for an unreadable block", async () => {
  reloadLatestVersion.mockResolvedValue("no_connection");
  _renderPage({ blocks: [UNKNOWN] });
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  await screen.findByText(/One part can.t be shown/);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  });
  expect(reloadLatestVersion).toHaveBeenCalled();
  expect(await screen.findByText(/No connection\./)).toBeVisible();
});

it("counts a subtitle as readable when the page has no body text", async () => {
  _renderPage({ header: { title: "Results", subtitle: "This year's totals" } });
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));

  expect(await screen.findByText("This year's totals")).toBeVisible();
  expect(screen.queryByText(/There is nothing to read yet/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Show the first" })).toBeNull();
});

it("treats a cleared nested list and empty header fields as a blank page", async () => {
  _renderPage({
    header: { title: "Results", subtitle: "", author: "", date: "" },
    blocks: [
      {
        ...CLEARED_LIST,
        list: {
          ordered: false,
          items: [{ content: [], lists: [CLEARED_LIST.list] }],
        },
      },
    ],
  });
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));

  expect(await screen.findByText(/There is nothing to read yet/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Show the first" })).toBeNull();
});

it("reports an unreadable block before omitted spots or a blank page", async () => {
  _renderPage({ blocks: [UNKNOWN, OMITTED_TEXT] });
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));

  expect(await screen.findByText(/One part can.t be shown/)).toBeVisible();
  expect(screen.queryByText(/empty spot is left out/)).toBeNull();
  expect(screen.queryByText(/There is nothing to read yet/)).toBeNull();
});

const layoutBlocks: ReadonlyArray<[string, DataPageDocument.Block, string]> = [
  [
    "a column",
    {
      type: "row",
      id: "row",
      columns: [
        { id: "left", width: 600, blocks: [OMITTED_TEXT] },
        {
          id: "right",
          width: 600,
          blocks: [
            {
              type: "paragraph",
              id: "right-text",
              content: [{ type: "text", text: "Filled" }],
            },
          ],
        },
      ],
    },
    "omitted-text",
  ],
  [
    "a box",
    {
      type: "container",
      id: "box",
      surface: "card",
      blocks: [OMITTED_TEXT],
    },
    "omitted-text",
  ],
  [
    "a canvas item with other blocks",
    {
      type: "canvas",
      id: "canvas",
      height: 200,
      items: [
        {
          id: "item",
          x: 0,
          y: 0,
          width: 600,
          height: 120,
          blocks: [
            OMITTED_TEXT,
            {
              type: "paragraph",
              id: "filled",
              content: [{ type: "text", text: "Filled" }],
            },
          ],
        },
      ],
    },
    "omitted-text",
  ],
  [
    "a canvas item with one block",
    {
      type: "canvas",
      id: "canvas",
      height: 200,
      items: [
        {
          id: "item",
          x: 0,
          y: 0,
          width: 600,
          height: 120,
          blocks: [OMITTED_TEXT],
        },
      ],
    },
    "item",
  ],
];

it.each(layoutBlocks)(
  "reveals the first omitted block in %s",
  async (_name, block, expectedId) => {
    const current = _renderPage({ blocks: [block] });
    fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Show the first" }),
    );

    const selection = current.state.selection;
    expect(selection).toBeInstanceOf(NodeSelection);
    expect((selection as NodeSelection).node.attrs.id).toBe(expectedId);
    expect(current.view.dom).toHaveFocus();
  },
);
