import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { ChartGadgetSettings } from "@/views/DataPageView/gadgets/ChartGadget/ChartGadgetSettings";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return [];
    },
  };
});
// No filter is in use here, so no fields are read and no query client or
// router is needed.
vi.mock(
  "@/views/DataPageView/page/filters/useSourceFields/useSourceFields",
  () => {
    return {
      useSourceFields: () => {
        return { fields: undefined, isLoading: false, hasFailed: false };
      },
    };
  },
);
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
      createLiveGadgetDataSource: () => {
        return { key: "test" };
      },
    };
  },
);
vi.mock(
  "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult",
  () => {
    return {
      useGadgetResult: () => {
        return {
          load: { status: "ready", result: { type: "map" } },
          isLoading: false,
          retry: vi.fn(),
        };
      },
    };
  },
);
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/DatasetSelect", () => {
  return {
    DatasetSelect: () => {
      return null;
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/AskInWords", () => {
  return {
    AskInWords: () => {
      return null;
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/AdvancedSql", () => {
  return {
    AdvancedSql: () => {
      return null;
    },
  };
});
vi.mock(
  "@/views/DataPageView/gadgets/ChartGadget/bindChartColumns/bindChartColumns",
  () => {
    return {
      bindChartColumns: ({ settings }: { settings: Settings }) => {
        return {
          columns: [],
          vizConfig: settings.columns.vizConfig,
          registry:
            settings.columns.keyedBy === "columnId"
              ? { ...settings.columns.registry, scopeKey: "reconciled" }
              : {},
        };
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
          defaultHeight: 320,
          label: { id: "Chart" },
          editLabel: { id: "Edit chart" },
          drawing: {
            type: "data",
            renderWidget: () => {
              return <div>Chart drawing</div>;
            },
            renderSettings: ({
              settings,
              onChange,
            }: {
              settings: Settings;
              onChange: (nextSettings: Settings) => void;
            }) => {
              return (
                <ChartGadgetSettings settings={settings} onChange={onChange} />
              );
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
it("undoes a chart series label as one field", async () => {
  const hosts = createWidgetHostRegistry();
  const block: DataPageDocument.GadgetBlock = {
    id: "chart",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql: "SELECT 1" },
      columns: {
        keyedBy: "columnId",
        vizConfig: {
          vizType: "scatter",
          series: [
            { key: "y", xKey: "x" },
            { key: "z", xKey: "x" },
          ],
        },
        registry: {
          version: 1,
          scopeKey: "chart",
          sqlKey: "SELECT 1",
          columns: [],
        },
      },
    },
  };
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: createDataPageExtensions({
      widgetHosts: hosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      interactions: createPageInteractions(),
    }),
    content: DataPageEditorAdapter.toEditor({
      ...DataPageDocument.makeEmpty(),
      blocks: [block],
    }),
  });
  render(
    <DataPageEditorSessionContext.Provider
      value={{ editor, widgetHosts: hosts } as DataPageEditorSession}
    >
      <WidgetHostLayer />
    </DataPageEditorSessionContext.Provider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Edit chart" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Colors and labels" }),
  );
  const label = screen.getAllByRole("textbox", { name: "Series label" })[0]!;
  ["B", "Be", "Bed", "Beds"].forEach((value) => {
    fireEvent.change(label, { target: { value } });
  });
  const saved = () => {
    return DataPageDocument.getGadgetBlocks(
      DataPageEditorAdapter.fromEditor(editor.getJSON()),
    )[0]!.settings as {
      columns: { vizConfig: { series: Array<{ label?: string }> } };
    };
  };
  expect(saved().columns.vizConfig.series?.[0]).toMatchObject({
    label: "Beds",
  });
  act(() => {
    editor.commands.undo();
  });
  expect(saved().columns.vizConfig.series?.[0]).not.toHaveProperty("label");
  const labels = screen.getAllByRole("textbox", { name: "Series label" });
  fireEvent.change(labels[0]!, { target: { value: "First" } });
  fireEvent.change(labels[1]!, { target: { value: "Second" } });
  act(() => {
    editor.commands.undo();
  });
  expect(saved().columns.vizConfig.series[0]).toMatchObject({ label: "First" });
  expect(saved().columns.vizConfig.series[1]).not.toHaveProperty("label");
  act(() => {
    editor.commands.undo();
  });
  expect(saved().columns.vizConfig.series[0]).not.toHaveProperty("label");
  fireEvent.click(screen.getByRole("button", { name: "Bars" }));
  fireEvent.click(screen.getByRole("button", { name: "Line" }));
  expect(saved().columns.vizConfig).toMatchObject({ vizType: "line" });
  act(() => {
    editor.commands.undo();
  });
  expect(saved().columns.vizConfig).toMatchObject({ vizType: "bar" });
});

it("undoes typed axis minimum and maximum independently", async () => {
  const hosts = createWidgetHostRegistry();
  const block: DataPageDocument.GadgetBlock = {
    id: "chart",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql: "SELECT 1" },
      columns: {
        keyedBy: "columnId",
        vizConfig: { vizType: "scatter", series: [{ key: "y", xKey: "x" }] },
        registry: {
          version: 1,
          scopeKey: "chart",
          sqlKey: "SELECT 1",
          columns: [],
        },
      },
    },
  };
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: createDataPageExtensions({
      widgetHosts: hosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      interactions: createPageInteractions(),
    }),
    content: DataPageEditorAdapter.toEditor({
      ...DataPageDocument.makeEmpty(),
      blocks: [block],
    }),
  });
  render(
    <DataPageEditorSessionContext.Provider
      value={{ editor, widgetHosts: hosts } as DataPageEditorSession}
    >
      <WidgetHostLayer />
    </DataPageEditorSessionContext.Provider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Edit chart" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Colors and labels" }),
  );
  const axis = () => {
    return (
      DataPageDocument.getGadgetBlocks(
        DataPageEditorAdapter.fromEditor(editor.getJSON()),
      )[0]!.settings as {
        columns: {
          vizConfig: {
            chartStyle?: { xAxis?: { min?: number; max?: number } };
          };
        };
      }
    ).columns.vizConfig.chartStyle?.xAxis;
  };
  const minimum = screen.getByLabelText("X axis minimum");
  ["1", "12", "123"].forEach((value) => {
    fireEvent.change(minimum, { target: { value } });
  });
  await waitFor(() => {
    return expect(axis()).toMatchObject({ min: 123 });
  });
  const maximum = screen.getByLabelText("X axis maximum");
  ["4", "45", "456"].forEach((value) => {
    fireEvent.change(maximum, { target: { value } });
  });
  expect(axis()).toMatchObject({ min: 123, max: 456 });
  act(() => {
    editor.commands.undo();
  });
  expect(axis()).toMatchObject({ min: 123 });
  expect(axis()).not.toHaveProperty("max");
  act(() => {
    editor.commands.undo();
  });
  expect(axis()?.min).toBeUndefined();
});
