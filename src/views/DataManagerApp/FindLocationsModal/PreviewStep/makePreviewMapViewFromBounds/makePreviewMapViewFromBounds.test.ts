import { describe, expect, it } from "vitest";
import { makePreviewMapViewFromBounds } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewMapViewFromBounds/makePreviewMapViewFromBounds";

const FRAME = { width: 560, height: 220, padding: 24 };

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

  it("never zooms out past the whole world", () => {
    const view = makePreviewMapViewFromBounds({
      bounds: [
        [-180, -85],
        [180, 85],
      ],
      ...FRAME,
    });

    expect(view.zoom).toBe(0);
  });
});
