import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import chromeCss from "@/views/GisApp/shell/MapShell/MapShell.module.css";
import type { Map as MapLibreMap, MarkerOptions } from "maplibre-gl";

const markerMock = vi.hoisted(() => {
  return {
    setLngLat: vi.fn(),
    addTo: vi.fn(),
    remove: vi.fn(),
    getLngLat: vi.fn(),
    getElement: vi.fn(),
  };
});
const createMarkerMock = vi.hoisted(() => {
  return vi.fn();
});
vi.mock("maplibre-gl", () => {
  return {
    Marker: vi.fn(function MockMarker(options: MarkerOptions) {
      createMarkerMock(options);
      markerMock.getElement.mockReturnValue(options.element);
      vi.spyOn(options.element!, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, 20, 20),
      );
      return markerMock;
    }),
  };
});
/** Marker mock shared by the preview geometry and lifecycle tests. */
export const marker = markerMock;
/** Records the marker options used to display the temporary pin. */
export const createMarker = createMarkerMock;
/** A public-place address candidate for the preview tests. */
export const CANDIDATE = {
  /** Address shown to the user. */
  label: "Public place",
  /** Latitude of the matching location. */
  latitude: 40.76,
  /** Longitude of the matching location. */
  longitude: -73.98,
  /** Provider confidence for this match. */
  confidence: 0.9,
};
/** Longitude and latitude of the candidate. */
export const POINT = [-73.98, 40.76];

type MapDouble = {
  map: {
    project: ReturnType<typeof vi.fn<() => { x: number; y: number }>>;
    getCanvas: () => HTMLCanvasElement;
    getPadding: () => {
      left: number;
      right: number;
      top: number;
      bottom: number;
    };
    getCanvasContainer: () => { clientWidth: number; clientHeight: number };
    getZoom: ReturnType<typeof vi.fn<() => number>>;
    easeTo: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn<(type: string, callback: () => void) => void>>;
    off: ReturnType<typeof vi.fn<(type: string) => void>>;
  };
  mapInstance: MapLibreMap;
  listeners: Map<string, () => void>;
  canvas: HTMLCanvasElement;
};

/** Builds a map double with a canvas and observable camera/listener methods. */
export function createMapDouble(inView: boolean): MapDouble {
  const listeners = new Map<string, () => void>();
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 200, 100, 100),
  );
  const map = {
    project: vi.fn(() => {
      return { x: inView ? 50 : 200, y: 50 };
    }),
    getCanvas: () => {
      return canvas;
    },
    getPadding: () => {
      return { left: 0, right: 0, top: 0, bottom: 0 };
    },
    getCanvasContainer: () => {
      return { clientWidth: 100, clientHeight: 100 };
    },
    getZoom: vi.fn(() => {
      return 10;
    }),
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
    canvas,
  };
}

/** Mounts chrome around the canvas to test browser occlusion. */
export function mountMapChrome(canvas: HTMLCanvasElement): {
  surface: HTMLDivElement;
  panel: HTMLElement;
} {
  const surface = document.createElement("div");
  const chrome = document.createElement("div");
  const column = document.createElement("div");
  const panel = document.createElement("section");
  surface.className = chromeCss.mapShellSurface!;
  chrome.className = chromeCss.mapShellChrome!;
  column.className = chromeCss.mapShellLeftColumn!;
  surface.append(canvas, chrome);
  chrome.append(column);
  column.append(panel);
  document.body.append(surface);
  return { surface, panel };
}
