import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { A, COUNTY, makeChart } from "./pageFiltersInEditor.fixtures";
import { chooseKern, openView } from "./pageViewSwitching.testFixtures";
import {
  conflictFixtureState,
  openConflictEditor,
  triggerEditorConflict,
} from "./savedPageConflictFixture";

it("keeps editing available in a 400-pixel window on a computer", async () => {
  vi.stubGlobal("innerWidth", 400);
  vi.spyOn(window.screen, "width", "get").mockReturnValue(1440);
  vi.spyOn(window.screen, "height", "get").mockReturnValue(900);
  await openConflictEditor();
  expect(screen.getByRole("radio", { name: "Edit" })).toBeChecked();
  expect(screen.getByRole("textbox", { name: "Page title" })).toBeVisible();
});

it("shows unsaved words and returns to the same mounted gadget", async () => {
  await openConflictEditor({
    document: {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Meals" },
      blocks: [{ type: "gadget", kind: "sample", id: "sample", settings: {} }],
    },
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Pressed 0 times" }),
  );
  const gadgetButton = screen.getByRole("button", { name: "Pressed 1 times" });
  const editor = conflictFixtureState.session!.editor;
  act(() => {
    editor.commands.insertContentAt(0, "Just typed");
  });
  openView("Reader");
  const reader = await screen.findByRole("article", { name: "Meals" });
  expect(within(reader).getByText("Just typed")).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(gadgetButton).not.toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));

  expect(screen.getByRole("button", { name: "Pressed 1 times" })).toBe(
    gadgetButton,
  );
  expect(screen.getByRole("textbox", { name: "Page title" })).toBeVisible();
});

it("closes Page setup and restores the history controls after preview", async () => {
  await openConflictEditor({ withPortals: true });
  const editor = conflictFixtureState.session!.editor;
  act(() => {
    editor.commands.insertContent("Just typed");
  });
  const undo = screen.getByRole("button", { name: "Undo" });
  const redo = screen.getByRole("button", { name: "Redo" });
  const setup = screen.getByRole("button", { name: "Page setup" });
  fireEvent.click(undo);
  expect(redo).toBeEnabled();
  fireEvent.click(setup);
  await screen.findByRole("dialog", { name: "Page setup" });
  const readerSwitch = screen.getByRole("radio", { name: "Reader" });
  act(() => {
    readerSwitch.focus();
  });
  fireEvent.click(readerSwitch);
  await screen.findByRole("article", { name: "Meals" });
  expect(readerSwitch).toHaveFocus();
  expect(screen.getByText("Reader view")).toHaveAttribute("role", "status");
  expect(screen.queryByRole("dialog", { name: "Page setup" })).toBeNull();
  expect(undo).toBeDisabled();
  expect(redo).toBeDisabled();
  expect(setup).toBeDisabled();

  openView("Phone");
  const phone = await screen.findByRole("region", { name: "Phone view" });
  expect(phone.tabIndex).toBe(0);
  expect(setup).toBeDisabled();

  fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));

  expect(setup).toBeEnabled();
  expect(redo).toBeEnabled();
  fireEvent.click(redo);
  expect(undo).toBeEnabled();
  fireEvent.click(undo);
  expect(editor.getText()).not.toContain("Just typed");
});

it("keeps editing controls disabled after a save conflict across views", async () => {
  await openConflictEditor();
  await triggerEditorConflict();
  for (const view of ["Reader", "Phone", "Edit"] as const) {
    openView(view);
    if (view !== "Edit") {
      await screen.findByRole("article", { name: "Meals" });
    }
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Redo" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Page setup" })).toBeNull();
  }
});

it("opens the reading view with editing disabled on a phone", async () => {
  vi.spyOn(window.screen, "width", "get").mockReturnValue(390);
  vi.spyOn(window.screen, "height", "get").mockReturnValue(844);
  const matchMedia = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const result = matchMedia(query);
    return query === "(pointer: coarse)"
      ? { ...result, matches: true }
      : result;
  });

  await openConflictEditor();

  expect(await screen.findByRole("article", { name: "Meals" })).toBeVisible();
  expect(
    screen.getByText("Open this page on a computer to edit it."),
  ).toBeVisible();
  expect(screen.queryByRole("radio", { name: "Edit" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Back to editing" })).toBeNull();
  expect(screen.getByRole("button", { name: "Page setup" })).toBeDisabled();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
});

it("lets readers try and reset a filter without saving it to the editor", async () => {
  await openConflictEditor({
    document: {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Meals" },
      filters: [{ ...COUNTY, mode: "select_single" }],
      blocks: [makeChart({ id: "chart", datasetId: A })],
    },
  });
  const { editor } = conflictFixtureState.session!;
  const before = editor.getJSON();
  openView("Reader");
  await screen.findByRole("article", { name: "Meals" });

  await chooseKern();

  expect(
    screen.getByText(/Filters you try here don't change the page/),
  ).toBeVisible();
  expect(editor.getJSON()).toEqual(before);
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
  expect(screen.queryByText(/Filters you try here/)).toBeNull();

  await chooseKern();
  openView("Phone");
  const phone = await screen.findByRole("region", { name: "Phone view" });
  expect(
    within(phone).getByRole("button", { name: "County, Kern" }),
  ).toBeVisible();
  openView("Edit");
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
  expect(editor.getJSON()).toEqual(before);

  openView("Reader");
  await screen.findByRole("article", { name: "Meals" });
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
});

await vi.hoisted(async () => {
  await import("./pageViewSwitching.testFixtures");
});
