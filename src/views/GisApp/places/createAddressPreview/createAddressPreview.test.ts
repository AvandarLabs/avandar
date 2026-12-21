// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createAddressPreview } from "./createAddressPreview";
import type { Map as MapLibreMap, MarkerOptions } from "maplibre-gl";

const marker = vi.hoisted(() => {
  return {
    setLngLat: vi.fn(),
    addTo: vi.fn(),
    remove: vi.fn(),
    getLngLat: vi.fn(),
  };
});
const createMarker = vi.hoisted(() => {
  return vi.fn();
});
vi.mock("maplibre-gl", () => {
  return {
    Marker: vi.fn(function MockMarker(options: MarkerOptions) {
      createMarker(options);
      return marker;
    }),
  };
});
const CANDIDATE = {
  label: "Public place",
  latitude: 40.76,
  longitude: -73.98,
  confidence: 0.9,
};
const POINT = [-73.98, 40.76];

function _createMap(inView: boolean) {
  const listeners = new Map<string, () => void>();
  const map = {
    project: () => {
      return { x: inView ? 50 : 200, y: 50 };
    },
    getCanvasContainer: () => {
      return { clientWidth: 100, clientHeight: 100 };
    },
    easeTo: vi.fn(),
    on: vi.fn((type: string, callback: () => void) => {
      listeners.set(type, callback);
    }),
    off: vi.fn((type: string) => {
      listeners.delete(type);
    }),
  };
  return {
    map,
    mapInstance: createPartialDoubleForTest<MapLibreMap>(map),
    listeners,
  };
}

describe("createAddressPreview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    marker.setLngLat.mockReturnValue(marker);
    marker.addTo.mockReturnValue(marker);
  });

  it("shows a numbered noninteractive marker in view without moving the camera", () => {
    const { map, mapInstance } = _createMap(true);
    const preview = createAddressPreview(mapInstance, CANDIDATE, 2);
    expect(preview.inView).toBe(true);
    expect(marker.setLngLat).toHaveBeenCalledWith(POINT);
    expect(marker.addTo).toHaveBeenCalledWith(mapInstance);
    expect(map.easeTo).not.toHaveBeenCalled();
    const options = createMarker.mock.calls[0]![0] as MarkerOptions;
    expect(options.element).toHaveTextContent("2");
    expect(options.element).toHaveAttribute("aria-hidden", "true");
    expect(options.draggable).toBe(false);
    preview.clear();
    preview.clear();
    expect(marker.remove).toHaveBeenCalledTimes(1);
  });

  it("only centers an off-screen point when asked to show it", () => {
    const { map, mapInstance } = _createMap(false);
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1);
    expect(preview.inView).toBe(false);
    expect(map.easeTo).not.toHaveBeenCalled();
    preview.show();
    expect(map.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: POINT }),
    );
    preview.clear();
    preview.show();
    expect(map.easeTo).toHaveBeenCalledTimes(1);
  });

  it("disposes the marker when the map is removed", () => {
    const { map, mapInstance, listeners } = _createMap(true);
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1);
    listeners.get("remove")?.();
    preview.show();
    preview.clear();
    expect(marker.remove).toHaveBeenCalledTimes(1);
    expect(map.easeTo).not.toHaveBeenCalled();
  });

  it("has harmless preview actions if no map exists", () => {
    const preview = createAddressPreview(undefined, CANDIDATE, 1);
    expect(preview.inView).toBe(false);
    expect(() => {
      preview.show();
      preview.clear();
    }).not.toThrow();
    expect(createMarker).not.toHaveBeenCalled();
  });
});
