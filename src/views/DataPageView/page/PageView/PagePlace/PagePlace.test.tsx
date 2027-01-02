import { expect, it, vi } from "vitest";
import { PagePlace } from "./PagePlace";

it("captures and restores only tiles belonging to the visible view", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML =
    '<div hidden><div data-tile-id="same"></div></div><div data-tile-id="same"></div>';
  const [hidden, visible] =
    scroller.querySelectorAll<HTMLElement>("[data-tile-id]");
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 100),
  );
  vi.spyOn(hidden!, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 100, 300),
  );
  vi.spyOn(visible!, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 150, 100, 40),
  );
  const scrollBy = vi.spyOn(scroller, "scrollBy");
  const place = PagePlace.fromScroller(scroller);
  expect(place).toEqual({ blockId: "same", offset: 50 });
  PagePlace.restoreInScroller(scroller, { blockId: "same", offset: 20 });
  expect(scrollBy).toHaveBeenCalledWith({ top: 30 });
});

it("ignores a hidden filter bar when capturing the visible page", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML =
    '<div hidden><div data-page-filter-bar data-sticky></div></div><div data-tile-id="visible"></div>';
  const hiddenBar = scroller.querySelector<HTMLElement>(
    "[data-page-filter-bar]",
  )!;
  const tile = scroller.querySelector<HTMLElement>("[data-tile-id]")!;
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
    top: 100,
  } as DOMRect);
  vi.spyOn(hiddenBar, "getBoundingClientRect").mockReturnValue({
    bottom: 500,
  } as DOMRect);
  vi.spyOn(tile, "getBoundingClientRect").mockReturnValue({
    top: 110,
    bottom: 150,
  } as DOMRect);
  expect(PagePlace.fromScroller(scroller)).toEqual({
    blockId: "visible",
    offset: 10,
  });
});

it("uses the first visible block in visual order", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML =
    '<div data-tile-id="later"></div><div data-tile-id="first"></div>';
  const tiles = scroller.querySelectorAll<HTMLElement>("[data-tile-id]");
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
    top: 100,
  } as DOMRect);
  vi.spyOn(tiles[0]!, "getBoundingClientRect").mockReturnValue({
    top: 200,
    bottom: 250,
  } as DOMRect);
  vi.spyOn(tiles[1]!, "getBoundingClientRect").mockReturnValue({
    top: 120,
    bottom: 160,
  } as DOMRect);
  expect(PagePlace.fromScroller(scroller)).toEqual({
    blockId: "first",
    offset: 20,
  });
});

it("captures the visible child of a tall row and restores its offset when the row stacks", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML = `
    <div data-page-filter-bar data-sticky></div>
    <div data-tile-id="row">
      <div data-tile-id="column">
        <div data-tile-id="earlier"></div>
        <div data-tile-id="anchor"></div>
      </div>
    </div>`;
  const filter = scroller.firstElementChild!;
  const [row, column, earlier, anchor] =
    scroller.querySelectorAll("[data-tile-id]");
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 100, 500, 400),
  );
  const filterBounds = vi
    .spyOn(filter, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 100, 500, 40));
  vi.spyOn(row!, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, -200, 500, 900),
  );
  vi.spyOn(column!, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, -200, 250, 900),
  );
  vi.spyOn(earlier!, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 70, 250, 50),
  );
  const anchorBounds = vi
    .spyOn(anchor!, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 145, 250, 80));

  const place = PagePlace.fromScroller(scroller);
  expect(place).toEqual({ blockId: "anchor", offset: 5 });

  filterBounds.mockReturnValue(new DOMRect(0, 220, 390, 60));
  anchorBounds.mockReturnValue(new DOMRect(0, 730, 390, 80));
  const scroll = vi.spyOn(scroller, "scrollBy");

  PagePlace.restoreInScroller(scroller, place);

  expect(scroll).toHaveBeenCalledWith({ top: 565 });
});

it("keeps the visible container when its child is below the scrollport", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML =
    '<div data-tile-id="canvas"><div data-tile-id="below"></div></div>';
  const [canvas, below] = scroller.querySelectorAll("[data-tile-id]");
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 100, 500, 400),
  );
  vi.spyOn(canvas!, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 80, 500, 900),
  );
  vi.spyOn(below!, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 600, 250, 100),
  );

  expect(PagePlace.fromScroller(scroller)).toEqual({
    blockId: "canvas",
    offset: -20,
  });
});
