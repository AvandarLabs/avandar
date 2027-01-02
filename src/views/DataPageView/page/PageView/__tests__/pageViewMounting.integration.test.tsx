import { expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { fireEvent, render, screen } from "@/test-utils";
import { DataPageEditorSessionContext } from "../../DataPageEditorSession";
import { PageViewArea } from "../PageViewArea";
import { PageViewProvider } from "../PageViewContext";
import { PageViewSwitch } from "../PageViewSwitch";
import type { DataPageEditorSession } from "../../DataPageEditorSession";

vi.mock("../PageReaderView/PageReaderView", () => {
  return {
    PageReaderView: () => {
      return <div>Reader content</div>;
    },
  };
});

it("keeps the editor mounted when changing views", async () => {
  const blur = vi.fn();
  const session = createPartialDoubleForTest<DataPageEditorSession>({
    editor: { commands: { blur } },
  });
  render(
    <DataPageEditorSessionContext.Provider value={session}>
      <PageViewProvider>
        <PageViewSwitch />
        <PageViewArea>
          <input aria-label="Editor state" defaultValue="kept" />
        </PageViewArea>
      </PageViewProvider>
    </DataPageEditorSessionContext.Provider>,
  );
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  expect(await screen.findByText("Reader content")).toBeVisible();
  expect(
    screen.getByLabelText("Editor state", { selector: "input" }),
  ).not.toBeVisible();
  expect(blur).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("radio", { name: "Edit" }));
  expect(screen.getByLabelText("Editor state")).toHaveValue("kept");
});

it("announces each page view to assistive technology", () => {
  const session = createPartialDoubleForTest<DataPageEditorSession>({
    editor: { commands: { blur: vi.fn() } },
  });
  render(
    <DataPageEditorSessionContext.Provider value={session}>
      <PageViewProvider>
        <PageViewSwitch />
      </PageViewProvider>
    </DataPageEditorSessionContext.Provider>,
  );
  expect(screen.getByRole("status")).toHaveTextContent("Editing");
  fireEvent.click(screen.getByRole("radio", { name: "Reader" }));
  expect(screen.getByRole("status")).toHaveTextContent("Reader view");
  fireEvent.click(screen.getByRole("radio", { name: "Phone" }));
  expect(screen.getByRole("status")).toHaveTextContent("Phone view");
});
