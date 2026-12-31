/** Exercises page filters reaching the gadgets of an open page. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, render, screen, waitFor } from "@/test-utils";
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

const COUNTY: DataPageDocument.Filter = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};

let editor: Editor;
afterEach(() => {
  return editor?.destroy();
});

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

function _setup(): void {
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
      blocks: [
        { id: "text", type: "paragraph", content: [] },
        _chart("chartA", A),
        _chart("chartB", B),
      ],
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
