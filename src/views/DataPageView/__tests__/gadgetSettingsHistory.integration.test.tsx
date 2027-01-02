import { Editor } from "@tiptap/core";
import { useContext } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, within } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { GadgetSettingsContext } from "@/views/DataPageView/gadgets/GadgetSettingsContext";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { updateGadgetBlock } from "@/views/DataPageView/widgets/updateGadgetBlock";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { Json } from "$/types/database.types";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

const spy = vi.hoisted(() => {
  return vi.fn();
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
            renderWidget: ({ block }: { block: { id: string } }) => {
              spy(block.id);
              return <div>Drawing {block.id}</div>;
            },
            renderSettings: ({
              settings,
              onChange,
            }: {
              settings: Json;
              onChange: (nextSettings: Json) => void;
            }) => {
              return <Settings settings={settings} onChange={onChange} />;
            },
          },
        };
      },
    },
  };
});
function Settings(props: {
  settings: Json;
  onChange: (nextSettings: Json) => void;
}) {
  const { settings, onChange } = props;
  const context = useContext(GadgetSettingsContext);
  const current = settings as { unit?: string };
  return (
    <>
      <button
        onClick={() => {
          return onChange({
            ...current,
            query: { sql: "SELECT 2" },
            valueColumn: "a",
          });
        }}
      >
        First choice
      </button>
      <button
        onClick={() => {
          return onChange({
            ...current,
            query: { sql: "SELECT 3" },
            valueColumn: "b",
          });
        }}
      >
        Second choice
      </button>
      <label>
        Unit
        <input
          value={current.unit ?? ""}
          onChange={(event) => {
            return onChange({ ...current, unit: event.currentTarget.value });
          }}
        />
      </label>
      {context.showTitleControl}
    </>
  );
}
let editor: Editor;
afterEach(() => {
  return editor?.destroy();
});
const number = (id: string): DataPageDocument.GadgetBlock => {
  return {
    id,
    type: "gadget",
    kind: "number",
    settings: { query: { sql: "SELECT 1" } },
  };
};
function setup() {
  const hosts = createWidgetHostRegistry();
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({
    element,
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
      blocks: [number("one"), number("two")],
    }),
  });
  render(
    <DataPageEditorSessionContext.Provider
      value={{ editor, widgetHosts: hosts } as DataPageEditorSession}
    >
      <WidgetHostLayer />
    </DataPageEditorSessionContext.Provider>,
  );
  return editor;
}
function get(id: string) {
  return DataPageDocument.getGadgetBlocks(
    DataPageEditorAdapter.fromEditor(editor.getJSON()),
  ).find((block) => {
    return block.id === id;
  })!;
}
it("does not redraw a different block", async () => {
  setup();
  await screen.findByText("Drawing one");
  const numCallsForFirstBlock = spy.mock.calls.filter(([id]) => {
    return id === "one";
  }).length;
  act(() => {
    return updateGadgetBlock(editor, { id: "two", changes: { name: "Beds" } });
  });
  expect(
    spy.mock.calls.filter(([id]) => {
      return id === "one";
    }).length,
  ).toBe(numCallsForFirstBlock);
});
it("undoes a typed unit as one step and the title switch separately", async () => {
  setup();
  await screen.findByText("Drawing one");
  const regions = screen.getAllByRole("region");
  fireEvent.click(
    within(regions[0]!).getByRole("button", { name: "Edit number" }),
  );
  const unit = await screen.findByRole("textbox", { name: "Unit" });
  ["b", "be", "bed", "beds"].forEach((value) => {
    fireEvent.change(unit, { target: { value } });
  });
  fireEvent.click(screen.getByRole("switch", { name: "Show title" }));
  expect(get("one").hideName).toBe(true);
  act(() => {
    editor.commands.undo();
  });
  expect(get("one").hideName).toBeUndefined();
  expect(get("one").settings).toMatchObject({ unit: "beds" });
  act(() => {
    editor.commands.undo();
  });
  expect(get("one").settings).not.toHaveProperty("unit");
});

it("keeps consecutive structured choices in separate undo steps", async () => {
  setup();
  await screen.findByText("Drawing one");
  fireEvent.click(
    within(screen.getAllByRole("region")[0]!).getByRole("button", {
      name: "Edit number",
    }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "First choice" }));
  fireEvent.click(screen.getByRole("button", { name: "Second choice" }));
  act(() => {
    editor.commands.undo();
  });
  expect(get("one").settings).toMatchObject({
    query: { sql: "SELECT 2" },
    valueColumn: "a",
  });
  act(() => {
    editor.commands.undo();
  });
  expect(get("one").settings).toMatchObject({ query: { sql: "SELECT 1" } });
});

it("closes settings with Escape while the edit button still has focus", async () => {
  setup();
  await screen.findByText("Drawing one");
  const trigger = within(screen.getAllByRole("region")[0]!).getByRole(
    "button",
    { name: "Edit number" },
  );
  trigger.focus();
  fireEvent.click(trigger);
  await screen.findByRole("button", { name: "First choice" });
  fireEvent.keyDown(trigger, { key: "Escape" });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).toHaveFocus();
});
