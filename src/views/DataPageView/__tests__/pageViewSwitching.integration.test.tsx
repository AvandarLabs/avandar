import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { SavedPageSignOutGuard } from "@/lib/auth/SavedPageSignOutGuard";
import { getPagePlace } from "@/views/DataPageView/page/PageView/pagePlace";
import { A, COUNTY, FIELDS, makeChart, READY } from "./pageFiltersInEditor.fixtures";
import { startPicture } from "./pictureLeavingFixtures";
import {
  conflictFixtureState,
  openConflictEditor,
  triggerEditorConflict,
} from "./savedPageConflictFixture";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

const data = vi.hoisted(() => ({
  key: "page-view",
  load: vi.fn(),
  getFields: vi.fn(),
  getFieldValues: vi.fn(),
  getMapSource: vi.fn(),
}));

vi.mock("@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource", () => ({
  createLiveGadgetDataSource: () => data,
}));
vi.mock("@/views/DataPageView/gadgets/ChartGadget/ChartGadgetWidget", () => ({
  ChartGadgetWidget: () => null,
}));

beforeEach(() => {
  data.load.mockResolvedValue(READY);
  data.getFields.mockResolvedValue(FIELDS);
  data.getFieldValues.mockResolvedValue({ values: ["Kern"], hasMore: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function _openView(name: "Edit" | "Reader" | "Phone"): void {
  fireEvent.click(screen.getByRole("radio", { name }));
}

async function _chooseKern(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
}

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
  fireEvent.click(await screen.findByRole("button", { name: "Pressed 0 times" }));
  const gadgetButton = screen.getByRole("button", { name: "Pressed 1 times" });
  const editor = conflictFixtureState.session!.editor;
  act(() => {
    editor.commands.insertContentAt(0, "Just typed");
  });
  _openView("Reader");
  const reader = await screen.findByRole("article", { name: "Meals" });
  expect(within(reader).getByText("Just typed")).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(gadgetButton).not.toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));

  expect(screen.getByRole("button", { name: "Pressed 1 times" })).toBe(gadgetButton);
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

  _openView("Phone");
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
    _openView(view);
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
    return query === "(pointer: coarse)" ? { ...result, matches: true } : result;
  });

  await openConflictEditor();

  expect(await screen.findByRole("article", { name: "Meals" })).toBeVisible();
  expect(screen.getByText("Open this page on a computer to edit it.")).toBeVisible();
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
  _openView("Reader");
  await screen.findByRole("article", { name: "Meals" });

  await _chooseKern();

  expect(screen.getByText(/Filters you try here don't change the page/)).toBeVisible();
  expect(editor.getJSON()).toEqual(before);
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
  expect(screen.queryByText(/Filters you try here/)).toBeNull();

  await _chooseKern();
  _openView("Phone");
  const phone = await screen.findByRole("region", { name: "Phone view" });
  expect(within(phone).getByRole("button", { name: "County, Kern" })).toBeVisible();
  _openView("Edit");
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
  expect(editor.getJSON()).toEqual(before);

  _openView("Reader");
  await screen.findByRole("article", { name: "Meals" });
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
});

it.each([
  { blocks: [], initial: "There is nothing to read yet.", notice: "Filters you try here don't change the page." },
  {
    blocks: [
      { type: "paragraph", id: "summary", hint: "Summarize", content: [] },
      { type: "image", id: "picture", picture: null, alt: "" },
    ],
    initial: "2 empty spots are left out.",
    notice: "2 empty spots are left out.",
  },
] satisfies Array<{
  blocks: DataPageDocument.Block[];
  initial: string;
  notice: string;
}>)("shows $notice after trying a filter on a sparse page", async ({ blocks, initial, notice }) => {
  await openConflictEditor({
    document: {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Meals" },
      filters: [{ ...COUNTY, mode: "select_single" }],
      blocks,
    },
  });
  _openView("Reader");
  const line = await screen.findByText(/What readers see/);
  expect(line).toHaveTextContent(initial);

  await _chooseKern();

  expect(line).toHaveTextContent(notice);
  if (initial !== notice) {
    expect(line).not.toHaveTextContent(initial);
  }
});

it("locks the reader and its open filter while a picture is still being added", async () => {
  const upload = Promise.withResolvers<Awaited<ReturnType<typeof DataPagePictureClient.upload>>>();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "saved", revision: 2 });
  const { router } = await openConflictEditor({
    save,
    withPortals: true,
    document: {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Meals" },
      filters: [{ ...COUNTY, mode: "select_single" }],
      blocks: [makeChart({ id: "chart", datasetId: A })],
    },
  });
  _openView("Reader");
  const reader = await screen.findByRole("article", { name: "Meals" });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  const filter = await screen.findByRole("dialog", { name: "County" });
  const frame = reader.closest<HTMLElement>("[data-data-page-editor]")!;
  expect(frame.contains(filter)).toBe(false);

  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContentAt(0, "Save this");
    startPicture({ key: "picture" });
    void SavedPageSignOutGuard.shouldBlock(router);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(250);
  });

  expect(frame.inert).toBe(true);
  expect.soft(filter.inert || !filter.isConnected).toBe(true);
  const warning = screen.getByRole("dialog", { name: "A picture is still being added" });
  fireEvent.click(within(warning).getByRole("button", { name: "Stay" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });

  expect(frame.inert).toBe(false);
  if (filter.isConnected) {
    expect(filter.inert).toBe(false);
  }
  expect(reader).toBeVisible();
});

it("keeps the same tile under the filter bar when a row reflows in Phone view", async () => {
  await openConflictEditor({
    document: {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Meals" },
      filters: [COUNTY],
      blocks: [{
        type: "row",
        id: "row",
        columns: [
          {
            id: "earlier-column",
            width: 600,
            blocks: [{ type: "paragraph", id: "earlier", content: [{ type: "text", text: "Earlier" }] }],
          },
          {
            id: "anchor-column",
            width: 600,
            blocks: [{ type: "paragraph", id: "anchor", content: [{ type: "text", text: "Keep this in view" }] }],
          },
        ],
      }],
    },
  });
  const outer = screen.getByTestId("scroll-area");
  vi.spyOn(HTMLElement.prototype, "scrollBy").mockImplementation(function (
    this: HTMLElement,
    options?: ScrollToOptions,
  ) {
    this.scrollTop += options?.top ?? 0;
  } as HTMLElement["scrollBy"]);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const phone = this.closest<HTMLElement>("[data-phone-view-scroll]");
    const scroller = phone ?? outer;
    const origin = phone ? 136 : 100;
    if (this === scroller) {
      return new DOMRect(0, origin, 400, 600);
    }
    const inReader = this.closest("article") !== null;
    if (this.matches("[data-page-filter-bar]")) {
      const height = phone ? 70 : inReader ? 44 : 36;
      return new DOMRect(0, origin + Math.max(240 - scroller.scrollTop, 0), 400, height);
    }
    const { tileId } = this.dataset;
    const rowTop = phone ? 360 : inReader ? 330 : 300;
    if (tileId === "row" || tileId?.endsWith("-column")) {
      return phone && tileId !== "row"
        ? new DOMRect()
        : new DOMRect(0, origin + rowTop - scroller.scrollTop, 400, 900);
    }
    const anchor = tileId === "anchor";
    const offset = anchor ? (phone ? 770 : inReader ? 650 : 540) : rowTop + 5;
    return new DOMRect(0, origin + offset - scroller.scrollTop, 400, 80);
  });
  _openView("Reader");

  expect(await screen.findByText(/What readers see/)).toBeVisible();
  expect(outer.scrollTop).toBe(0);
  _openView("Edit");
  outer.scrollTop = 505;
  expect(getPagePlace(outer)).toEqual({ blockId: "anchor", offset: -1 });

  _openView("Reader");

  await screen.findByRole("article", { name: "Meals" });
  expect(outer.scrollTop).toBe(607);

  _openView("Phone");

  const phone = await screen.findByRole("region", { name: "Phone view" });
  expect(phone.scrollTop).toBe(701);
  const nestedTile = within(phone).getByText("Keep this in view");
  const filterBar = within(phone).getByRole("group", { name: "Page filters" });
  expect(nestedTile).toHaveAttribute("data-tile-id", "anchor");
  expect(nestedTile.getBoundingClientRect().top - filterBar.getBoundingClientRect().bottom).toBe(-1);
  // The outer scroller stops scrolling once the phone frame fills it.
  outer.scrollTop = 0;
  phone.scrollTop = 680;
  _openView("Reader");

  expect(outer.scrollTop).toBe(586);

  _openView("Edit");

  expect(outer.scrollTop).toBe(484);
});
