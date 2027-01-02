/** What an open page keeps when a filter makes the editor redraw. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import {
  A,
  B,
  COUNTY,
  FIELDS,
  makeChart,
  READY,
} from "./pageFiltersInEditor.fixtures";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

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
      const columns = [{ name: "County", detectedDataType: "VARCHAR" }];
      const id = "00000000-0000-4000-8000-000000000002";
      return [{ id, name: "Hospital beds", columns }];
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

let editor: Editor;
afterEach(() => {
  editor?.destroy();
  vi.resetAllMocks();
  document.body.replaceChildren();
});

function _setup(blocks: DataPageDocument.GadgetBlock[]): void {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue(FIELDS);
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
      filters: [COUNTY],
      blocks,
    }),
  });
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <DataPageEditorSessionContext.Provider
        value={{ editor, widgetHosts } as DataPageEditorSession}
      >
        <WidgetHostLayer />
      </DataPageEditorSessionContext.Provider>
    </QueryClientProvider>,
  );
}

/**
 * Presses a button in a block with focus on it, and expects the block around
 * it to have focus once the page is drawn again.
 */
async function _expectBlockFocusAfter(name: string): Promise<void> {
  const button = await screen.findByRole("button", { name });
  const region = button.closest("section");
  act(() => {
    button.focus();
  });
  fireEvent.click(button);
  await waitFor(() => {
    return expect(button).not.toBeInTheDocument();
  });
  expect(region).toHaveFocus();
}

it("leaves focus on the block once it is made to follow", async () => {
  _setup([makeChart({ id: "chartB", datasetId: B })]);
  source.getFields.mockResolvedValue({
    datasets: { [A]: ["county"], [B]: ["County"] },
    caseTypes: {},
  });
  act(() => {
    setDataPageAttribute(editor, {
      name: "filters",
      value: [{ ...COUNTY, defaults: ["Kern"] }],
    });
  });
  await _expectBlockFocusAfter("Filter this too");
});

it("leaves focus on the block once its empty choice is cleared", async () => {
  _setup([makeChart({ id: "chartA", datasetId: A })]);
  source.load.mockResolvedValue({ status: "empty" });
  act(() => {
    setDataPageAttribute(editor, {
      name: "filters",
      value: [{ ...COUNTY, defaults: ["Kern"] }],
    });
  });
  await _expectBlockFocusAfter("Clear County");
});

function _getHosts(): Element[] {
  return [...document.querySelectorAll("[data-gadget-host]")];
}

it("keeps every gadget's element over a filter choice", async () => {
  const blocks = ["a", "b", "c", "d", "e", "f", "g"].map((id) => {
    return makeChart({ id, datasetId: A });
  });
  _setup(blocks);
  await screen.findByText("Drawing g");
  const before = new Set(_getHosts());

  act(() => {
    setDataPageAttribute(editor, {
      name: "filters",
      value: [{ ...COUNTY, defaults: ["Kern"] }],
    });
  });
  await waitFor(() => {
    return expect(source.load).toHaveBeenCalledTimes(2);
  });

  expect(
    _getHosts().filter((host) => {
      return before.has(host);
    }),
  ).toHaveLength(7);
});
