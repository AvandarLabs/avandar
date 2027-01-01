import { expect, it, vi } from "vitest";
import { getPagePlace, showPagePlace } from "./pagePlace";

it("captures and restores only tiles belonging to the visible view", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML = '<div hidden><div data-tile-id="same"></div></div><div data-tile-id="same"></div>';
  const [hidden, visible] = scroller.querySelectorAll<HTMLElement>("[data-tile-id]");
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100));
  vi.spyOn(hidden!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 300));
  vi.spyOn(visible!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 150, 100, 40));
  const scrollBy = vi.spyOn(scroller, "scrollBy");
  const place = getPagePlace(scroller);
  expect(place).toEqual({ blockId: "same", offset: 50 });
  showPagePlace(scroller, { blockId: "same", offset: 20 });
  expect(scrollBy).toHaveBeenCalledWith({ top: 30 });
});

it("ignores a hidden filter bar when capturing the visible page", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML = '<div hidden><div data-page-filter-bar data-sticky></div></div><div data-tile-id="visible"></div>';
  const hiddenBar = scroller.querySelector<HTMLElement>("[data-page-filter-bar]")!;
  const tile = scroller.querySelector<HTMLElement>("[data-tile-id]")!;
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({ top: 100 } as DOMRect);
  vi.spyOn(hiddenBar, "getBoundingClientRect").mockReturnValue({ bottom: 500 } as DOMRect);
  vi.spyOn(tile, "getBoundingClientRect").mockReturnValue({ top: 110, bottom: 150 } as DOMRect);
  expect(getPagePlace(scroller)).toEqual({ blockId: "visible", offset: 10 });
});

it("uses the first visible block in visual order", () => {
  const scroller = document.createElement("div");
  scroller.innerHTML = '<div data-tile-id="later"></div><div data-tile-id="first"></div>';
  const tiles = scroller.querySelectorAll<HTMLElement>("[data-tile-id]");
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({ top: 100 } as DOMRect);
  vi.spyOn(tiles[0]!, "getBoundingClientRect").mockReturnValue({ top: 200, bottom: 250 } as DOMRect);
  vi.spyOn(tiles[1]!, "getBoundingClientRect").mockReturnValue({ top: 120, bottom: 160 } as DOMRect);
  expect(getPagePlace(scroller)).toEqual({ blockId: "first", offset: 20 });
});
