import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { SavedPageSignOutGuard } from "@/lib/auth/SavedPageSignOutGuard";
import { PagePlace } from "@/views/DataPageView/page/PageView/PagePlace/PagePlace";
import { A, COUNTY, makeChart } from "./pageFiltersInEditor.fixtures";
import { chooseKern, openView } from "./pageViewSwitching.testFixtures";
import { startPicture } from "./pictureLeavingFixtures";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

it.each([
  {
    blocks: [],
    initial: "There is nothing to read yet.",
    notice: "Filters you try here don't change the page.",
  },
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
}>)(
  "shows $notice after trying a filter on a sparse page",
  async ({ blocks, initial, notice }) => {
    await openConflictEditor({
      document: {
        ...DataPageDocument.makeEmpty(),
        header: { title: "Meals" },
        filters: [{ ...COUNTY, mode: "select_single" }],
        blocks,
      },
    });
    openView("Reader");
    const line = await screen.findByText(/What readers see/);
    expect(line).toHaveTextContent(initial);

    await chooseKern();

    expect(line).toHaveTextContent(notice);
    if (initial !== notice) {
      expect(line).not.toHaveTextContent(initial);
    }
  },
);

it("locks the reader and its open filter while a picture is still being added", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValue({ status: "saved", revision: 2 });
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
  openView("Reader");
  const reader = await screen.findByRole("article", { name: "Meals" });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  const filter = await screen.findByRole("dialog", { name: "County" });
  const frame = reader.closest<HTMLElement>("[data-data-page-editor]")!;
  expect(frame.contains(filter)).toBe(false);

  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContentAt(
      0,
      "Save this",
    );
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
  const warning = screen.getByRole("dialog", {
    name: "A picture is still being added",
  });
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
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            {
              id: "earlier-column",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "earlier",
                  content: [{ type: "text", text: "Earlier" }],
                },
              ],
            },
            {
              id: "anchor-column",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "anchor",
                  content: [{ type: "text", text: "Keep this in view" }],
                },
              ],
            },
          ],
        },
      ],
    },
  });
  const outer = screen.getByTestId("scroll-area");
  vi.spyOn(HTMLElement.prototype, "scrollBy").mockImplementation(function (
    this: HTMLElement,
    options?: ScrollToOptions,
  ) {
    this.scrollTop += options?.top ?? 0;
  } as HTMLElement["scrollBy"]);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const phone = this.closest<HTMLElement>("[data-phone-view-scroll]");
      const scroller = phone ?? outer;
      const origin = phone ? 136 : 100;
      if (this === scroller) {
        return new DOMRect(0, origin, 400, 600);
      }
      const inReader = this.closest("article") !== null;
      if (this.matches("[data-page-filter-bar]")) {
        const height = phone ? 70 : inReader ? 44 : 36;
        return new DOMRect(
          0,
          origin + Math.max(240 - scroller.scrollTop, 0),
          400,
          height,
        );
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
    },
  );
  openView("Reader");

  expect(await screen.findByText(/What readers see/)).toBeVisible();
  expect(outer.scrollTop).toBe(0);
  openView("Edit");
  outer.scrollTop = 505;
  expect(PagePlace.fromScroller(outer)).toEqual({
    blockId: "anchor",
    offset: -1,
  });

  openView("Reader");

  await screen.findByRole("article", { name: "Meals" });
  expect(outer.scrollTop).toBe(607);

  openView("Phone");

  const phone = await screen.findByRole("region", { name: "Phone view" });
  expect(phone.scrollTop).toBe(701);
  const nestedTile = within(phone).getByText("Keep this in view");
  const filterBar = within(phone).getByRole("group", { name: "Page filters" });
  expect(nestedTile).toHaveAttribute("data-tile-id", "anchor");
  expect(
    nestedTile.getBoundingClientRect().top -
      filterBar.getBoundingClientRect().bottom,
  ).toBe(-1);
  // The outer scroller stops scrolling once the phone frame fills it.
  outer.scrollTop = 0;
  phone.scrollTop = 680;
  openView("Reader");

  expect(outer.scrollTop).toBe(586);

  openView("Edit");

  expect(outer.scrollTop).toBe(484);
});

await vi.hoisted(async () => {
  await import("./pageViewSwitching.testFixtures");
});
