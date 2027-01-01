import { fireEvent, render, screen } from "@/test-utils";
import { expect, it, vi } from "vitest";
import { DataPageEditorSessionContext } from "../DataPageEditorSession";
import { PageViewProvider } from "./PageViewContext";
import { PageViewArea } from "./PageViewArea";
import { PageViewSwitch } from "./PageViewSwitch";
import type { DataPageEditorSession } from "../DataPageEditorSession";

vi.mock("./PageReaderView", () => ({ PageReaderView: () => <div>Reader content</div> }));

it("keeps the editor mounted when changing views", async () => {
  const blur = vi.fn();
  const session = { editor: { commands: { blur } } } as unknown as DataPageEditorSession;
  render(
    <DataPageEditorSessionContext.Provider value={session}>
      <PageViewProvider>
        <PageViewSwitch />
        <PageViewArea><input aria-label="Editor state" defaultValue="kept" /></PageViewArea>
      </PageViewProvider>
    </DataPageEditorSessionContext.Provider>,
  );
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  expect(await screen.findByText("Reader content")).toBeVisible();
  expect(screen.getByLabelText("Editor state", { selector: "input" })).not.toBeVisible();
  expect(blur).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("radio", { name: "Edit" }));
  expect(screen.getByLabelText("Editor state")).toHaveValue("kept");
});

it("announces each page view to assistive technology", () => {
  const session = { editor: { commands: { blur: vi.fn() } } } as unknown as DataPageEditorSession;
  render(<DataPageEditorSessionContext.Provider value={session}><PageViewProvider><PageViewSwitch /></PageViewProvider></DataPageEditorSessionContext.Provider>);
  expect(screen.getByRole("status")).toHaveTextContent("Editing");
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  expect(screen.getByRole("status")).toHaveTextContent("Reader view");
  fireEvent.click(screen.getByRole("radio", { name: "Phone" }));
  expect(screen.getByRole("status")).toHaveTextContent("Phone view");
});
