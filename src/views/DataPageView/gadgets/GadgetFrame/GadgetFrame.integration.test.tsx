import { Editor } from "@tiptap/core";
import { useContext } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@/test-utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { GadgetSettingsContext } from "@/views/DataPageView/gadgets/GadgetSettingsContext";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { updateGadgetBlock } from "@/views/DataPageView/widgets/updateGadgetBlock";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { Json } from "$/types/database.types";

const spy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => ({ useCurrentWorkspace: () => ({ id: "workspace" }) }));
vi.mock("@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource", () => ({ createLiveGadgetDataSource: () => ({ key: "test" }) }));
vi.mock("@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult", () => ({ useGadgetResult: () => ({ load: { status: "ready", result: { type: "map" } }, isLoading: false, retry: vi.fn() }) }));
vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", () => ({ GadgetViews: { all: [], get: () => ({ defaultHeight: 120, label: { id: "Number" }, drawing: { type: "data", renderWidget: ({ block }: { block: { id: string } }) => { spy(block.id); return <div>Drawing {block.id}</div>; }, renderSettings: ({ settings, onChange }: { settings: Json; onChange: (next: Json) => void }) => <Settings settings={settings} onChange={onChange} /> } }) } }));
function Settings({ settings, onChange }: { settings: Json; onChange: (next: Json) => void }) {
  const context = useContext(GadgetSettingsContext);
  const current = settings as { unit?: string };
  return <><button onClick={() => onChange({ ...current, query: { sql: "SELECT 2" }, valueColumn: "a" })}>First choice</button><button onClick={() => onChange({ ...current, query: { sql: "SELECT 3" }, valueColumn: "b" })}>Second choice</button><label>Unit<input value={current.unit ?? ""} onChange={event => onChange({ ...current, unit: event.currentTarget.value })} /></label>{context.showTitleControl}</>;
}
let editor: Editor;
afterEach(() => editor?.destroy());
const number = (id: string): DataPageDocument.GadgetBlock => ({ id, type: "gadget", kind: "number", settings: { query: { sql: "SELECT 1" } } });
function setup() {
  const hosts = createWidgetHostRegistry();
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({ element, extensions: createDataPageExtensions({ widgetHosts: hosts, onEnterGadget: () => false, onEnterTitle: () => {} }), content: DataPageEditorAdapter.toEditor({ ...DataPageDocument.makeEmpty(), blocks: [number("one"), number("two")] }) });
  render(<DataPageEditorSessionContext.Provider value={{ editor, widgetHosts: hosts } as DataPageEditorSession}><WidgetHostLayer /></DataPageEditorSessionContext.Provider>);
  return editor;
}
function get(id: string) { return DataPageDocument.getGadgetBlocks(DataPageEditorAdapter.fromEditor(editor.getJSON())).find(block => block.id === id)!; }
it("does not redraw a different block", async () => {
  setup();
  await screen.findByText("Drawing one");
  const count = spy.mock.calls.filter(([id]) => id === "one").length;
  act(() => updateGadgetBlock(editor, { id: "two", changes: { name: "Beds" } }));
  expect(spy.mock.calls.filter(([id]) => id === "one").length).toBe(count);
});
it("undoes a typed unit as one step and the title switch separately", async () => {
  setup();
  await screen.findByText("Drawing one");
  const regions = screen.getAllByRole("region");
  fireEvent.click(within(regions[0]!).getByRole("button", { name: "Edit number" }));
  const unit = await screen.findByRole("textbox", { name: "Unit" });
  for (const value of ["b", "be", "bed", "beds"]) fireEvent.change(unit, { target: { value } });
  fireEvent.click(screen.getByRole("switch", { name: "Show title" }));
  expect(get("one").hideName).toBe(true);
  act(() => { editor.commands.undo(); });
  expect(get("one").hideName).toBeUndefined();
  expect(get("one").settings).toMatchObject({ unit: "beds" });
  act(() => { editor.commands.undo(); });
  expect(get("one").settings).not.toHaveProperty("unit");
});

it("keeps consecutive structured choices in separate undo steps", async () => {
  setup();
  await screen.findByText("Drawing one");
  fireEvent.click(within(screen.getAllByRole("region")[0]!).getByRole("button", { name: "Edit number" }));
  fireEvent.click(await screen.findByRole("button", { name: "First choice" }));
  fireEvent.click(screen.getByRole("button", { name: "Second choice" }));
  act(() => { editor.commands.undo(); });
  expect(get("one").settings).toMatchObject({ query: { sql: "SELECT 2" }, valueColumn: "a" });
  act(() => { editor.commands.undo(); });
  expect(get("one").settings).toMatchObject({ query: { sql: "SELECT 1" } });
});

it("closes settings with Escape while the edit button still has focus", async () => {
  setup();
  await screen.findByText("Drawing one");
  const trigger = within(screen.getAllByRole("region")[0]!).getByRole("button", { name: "Edit number" });
  trigger.focus();
  fireEvent.click(trigger);
  await screen.findByRole("button", { name: "First choice" });
  fireEvent.keyDown(trigger, { key: "Escape" });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).toHaveFocus();
});
