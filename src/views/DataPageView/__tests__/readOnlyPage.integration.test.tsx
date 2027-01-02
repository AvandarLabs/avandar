/** A page that stops being editable offers no way to change it. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Editor } from "@tiptap/core";
import { useMemo } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { updateGadgetBlock } from "@/views/DataPageView/widgets/updateGadgetBlock";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { WidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { ReactNode } from "react";

const source = vi.hoisted(() => {
  return {
    key: "read-only",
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
vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", () => {
  return {
    GadgetViews: {
      all: [],
      get: () => {
        return {
          defaultHeight: 120,
          label: { id: "Number" },
          editLabel: { id: "Edit number" },
          drawing: {
            type: "data",
            renderSetup: () => {
              return <button type="button">Setup card</button>;
            },
            renderWidget: () => {
              return <div>Drawing</div>;
            },
            renderSettings: () => {
              return <button type="button">A setting</button>;
            },
          },
        };
      },
    },
  };
});

let editor: Editor;
afterEach(() => {
  return editor?.destroy();
});

function _number({
  id,
  sql,
}: {
  id: string;
  sql: string;
}): DataPageDocument.GadgetBlock {
  return {
    id,
    type: "gadget",
    kind: "number",
    name: `Name of ${id}`,
    settings: { query: { sql } },
  };
}

function Page({
  widgetHosts,
  isReadOnly,
}: {
  widgetHosts: WidgetHostRegistry;
  isReadOnly: boolean;
}): ReactNode {
  const session = useMemo(() => {
    return { editor, widgetHosts, isReadOnly } as DataPageEditorSession;
  }, [widgetHosts, isReadOnly]);
  return (
    <DataPageEditorSessionContext.Provider value={session}>
      <WidgetHostLayer />
    </DataPageEditorSessionContext.Provider>
  );
}

function _makeBlocks(): DataPageDocument.T["blocks"] {
  return [
    { id: "text", type: "paragraph", content: [] },
    _number({ id: "failed", sql: "SELECT 1" }),
    _number({ id: "gone", sql: "SELECT 2" }),
    {
      id: "blank",
      type: "gadget",
      kind: "chart",
      name: "Name of blank",
      settings: {
        query: { sql: "" },
        columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
      },
    },
  ];
}

function _setup() {
  const widgetHosts = createWidgetHostRegistry();
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({
    element,
    extensions: createDataPageExtensions({
      widgetHosts,
      interactions: createPageInteractions(),
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
    content: DataPageEditorAdapter.toEditor({
      ...DataPageDocument.makeEmpty(),
      blocks: _makeBlocks(),
    }),
  });
  const client = new QueryClient();
  const page = (isReadOnly: boolean) => {
    return (
      <QueryClientProvider client={client}>
        <Page widgetHosts={widgetHosts} isReadOnly={isReadOnly} />
      </QueryClientProvider>
    );
  };
  source.load.mockImplementation(async ({ loadRequest }) => {
    return {
      status: "unavailable",
      reason: loadRequest.sql === "SELECT 2" ? "deleted" : "failed",
    };
  });
  const view = render(page(false));
  return {
    setReadOnly: () => {
      act(() => {
        editor.setEditable(false);
      });
      view.rerender(page(true));
    },
  };
}

it("offers its settings, titles and setup while it can be edited", async () => {
  _setup();
  await screen.findByText("This couldn't load.");
  expect(screen.getAllByRole("textbox", { name: "Title" })).toHaveLength(3);
  expect(
    await screen.findByRole("button", { name: "Choose other data" }),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "Setup card" })).toBeVisible();
  fireEvent.click(screen.getAllByRole("button", { name: "Edit number" })[0]!);
  expect(await screen.findByRole("button", { name: "A setting" })).toBeTruthy();
});

it("offers nothing to change once it cannot be edited", async () => {
  const page = _setup();
  await screen.findByText("This couldn't load.");
  await screen.findByText("The data behind this was deleted.");
  fireEvent.click(screen.getAllByRole("button", { name: "Edit number" })[0]!);
  await screen.findByRole("button", { name: "A setting" });

  page.setReadOnly();

  expect(screen.queryByRole("textbox", { name: "Title" })).toBeNull();
  ["Edit number", "A setting", "Setup card", "Choose other data"].forEach(
    (name) => {
      expect(screen.queryByRole("button", { name })).toBeNull();
    },
  );
  expect(screen.getByText("Name of failed")).toBeVisible();
  expect(screen.getByText("Name of blank")).toBeVisible();
  expect(screen.getByText("The data behind this was deleted.")).toBeVisible();
  expect(screen.getByText("This couldn't load.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
});

it("leaves the document as it was when a change is tried", () => {
  const page = _setup();
  const before = editor.getJSON();
  page.setReadOnly();
  act(() => {
    updateGadgetBlock(editor, { id: "failed", changes: { name: "Beds" } });
    setDataPageAttribute(editor, {
      name: "filters",
      value: [
        {
          id: "county",
          label: "County",
          targets: [],
          mode: "contains",
          default: "a",
        },
      ],
    });
  });
  expect(editor.getJSON()).toEqual(before);
});

it.each(["", "tab"])(
  "keeps no add line that was open with %j typed in it",
  async (query) => {
    const page = _setup();
    const before = editor.getJSON();
    act(() => {
      editor.view.focus();
      AddLine.open(editor.view, 0);
    });
    expect(editor.state.doc.textContent).toBe("/");
    act(() => {
      editor.commands.insertContent(query);
    });

    page.setReadOnly();

    await act(async () => {
      await new Promise((resolve) => {
        return setTimeout(resolve, 0);
      });
    });
    expect(editor.getJSON()).toEqual(before);
  },
);
