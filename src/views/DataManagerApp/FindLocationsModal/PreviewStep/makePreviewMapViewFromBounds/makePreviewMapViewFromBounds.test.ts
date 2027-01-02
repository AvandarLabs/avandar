import { describe, expect, it } from "vitest";
import { makePreviewMapViewFromBounds } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewMapViewFromBounds/makePreviewMapViewFromBounds";

const FRAME = { width: 560, height: 220, padding: { x: 24, y: 24 } };

describe("makePreviewMapViewFromBounds", () => {
  it("shows the world when there is nothing to frame", () => {
    expect(
      makePreviewMapViewFromBounds({ bounds: undefined, ...FRAME }),
    ).toEqual({ center: [0, 0], zoom: 1 });
  });

  it("stops zooming in on a single place", () => {
    const view = makePreviewMapViewFromBounds({
      bounds: [
        [-3.75, 40.25],
        [-3.75, 40.25],
      ],
      ...FRAME,
    });

    expect(view.center[0]).toBeCloseTo(-3.75);
    expect(view.center[1]).toBeCloseTo(40.25);
    expect(view.zoom).toBe(14);
  });

  it("fits a wide box to the frame's width", () => {
    const view = makePreviewMapViewFromBounds({
      bounds: [
        [-90, 0],
        [90, 0],
      ],
      ...FRAME,
    });

    // Half the world in 512 of the 560 pixels is the whole world in 1024.
    expect(view.zoom).toBe(1);
    expect(view.center[0]).toBe(0);
  });

  it("zooms out below the whole world to fit a tall box", () => {
    const view = makePreviewMapViewFromBounds({
      bounds: [
        [-180, -85],
        [180, 85],
      ],
      ...FRAME,
    });

    expect(view.zoom).toBeLessThan(0);
  });

  it("fits a wide country in a phone's frame", () => {
    const view = makePreviewMapViewFromBounds({
      bounds: [
        [20.5, 54.7],
        [177.5, 64.73],
      ],
      width: 254,
      height: 218,
      padding: { x: 56, y: 24 },
    });

    expect(view.zoom).toBeCloseTo(-0.65, 2);
  });
});

describe("makePreviewMapViewFromBounds in a frame narrower than its padding", () => {
  it("still gives the map a number to zoom to", () => {
    const view = makePreviewMapViewFromBounds({
      bounds: [
        [-4, 40],
        [-3, 41],
      ],
      ...FRAME,
      width: 40,
    });

    expect(Number.isFinite(view.zoom)).toBe(true);
  });
});
