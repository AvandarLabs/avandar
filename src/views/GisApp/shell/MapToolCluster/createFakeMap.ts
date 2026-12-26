/** Shared map-tool fake for MapToolCluster and annotation gesture tests. */
import { vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";

type MapPointerHandler = (event: {
  lngLat: { lng: number; lat: number };
  originalEvent?: MouseEvent | PointerEvent;
  point: { x: number; y: number };
  preventDefault: () => void;
}) => void;

type PointerOptions = {
  shiftKey?: boolean;
  altKey?: boolean;
};

type EmitDomPointerOptions = {
  target: EventTarget;
  type: string;
  lng: number;
  lat: number;
  options?: PointerOptions;
};

function _emitDomPointer({
  target,
  type,
  lng,
  lat,
  options = {},
}: EmitDomPointerOptions): void {
  target.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 0,
      buttons: type === "pointermove" || type === "pointerdown" ? 1 : 0,
      clientX: lng,
      clientY: lat,
      shiftKey: options.shiftKey ?? false,
      altKey: options.altKey ?? false,
    }),
  );
}

function _createFakeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => {
    return {
      x: 0,
      y: 0,
      width: 800,
      height: 600,
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      toJSON: () => {
        return {};
      },
    };
  };
  document.body.append(canvas);
  return canvas;
}

function _createFakeMapInstance({
  canvas,
  dragPan,
  handlers,
}: {
  canvas: HTMLCanvasElement;
  dragPan: {
    disable: ReturnType<typeof vi.fn>;
    enable: ReturnType<typeof vi.fn>;
  };
  handlers: Record<string, MapPointerHandler | undefined>;
}): MapLibreMap {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The stub implements a subset of MapLibre's Map with simplified handler
     signatures, and MapLibre's overloaded on() and handler classes cannot be
     proven compatible with it. */
  return {
    on: (eventName: string, handler: MapPointerHandler) => {
      handlers[eventName] = handler;
    },
    off: vi.fn(),
    boxZoom: { disable: vi.fn(), enable: vi.fn() },
    doubleClickZoom: { disable: vi.fn(), enable: vi.fn() },
    dragPan,
    getCanvas: () => {
      return canvas;
    },
    unproject: (point: [number, number] | { x: number; y: number }) => {
      return Array.isArray(point)
        ? { lng: point[0], lat: point[1] }
        : { lng: point.x, lat: point.y };
    },
    project: (lngLat: { lng: number; lat: number } | [number, number]) => {
      return Array.isArray(lngLat)
        ? { x: lngLat[0], y: lngLat[1] }
        : { x: lngLat.lng, y: lngLat.lat };
    },
  } as unknown as MapLibreMap;
}

/** A fake MapLibre map plus the helpers that drive its pointer events. */
export type CreateFakeMapResult = {
  map: MapLibreMap;
  dragPan: {
    disable: ReturnType<typeof vi.fn>;
    enable: ReturnType<typeof vi.fn>;
  };
  emitClick: (lng: number, lat: number) => void;
  emitDblClick: (lng: number, lat: number) => void;
  emitPointerDown: (lng: number, lat: number, options?: PointerOptions) => void;
};

/** Builds an in-memory MapLibre map stub that dispatches pointer events. */
export function createFakeMap(): CreateFakeMapResult {
  const canvas = _createFakeCanvas();
  const handlers: Record<string, MapPointerHandler | undefined> = {};
  const dragPan = { disable: vi.fn(), enable: vi.fn() };
  const map = _createFakeMapInstance({ canvas, dragPan, handlers });
  const emit = ({
    eventName,
    lng,
    lat,
  }: {
    eventName: string;
    lng: number;
    lat: number;
  }): void => {
    handlers[eventName]?.({
      lngLat: { lng, lat },
      point: { x: lng, y: lat },
      preventDefault: vi.fn(),
    });
  };
  return {
    map,
    dragPan,
    emitClick: (lng, lat) => {
      emit({ eventName: "click", lng, lat });
    },
    emitDblClick: (lng, lat) => {
      emit({ eventName: "dblclick", lng, lat });
    },
    emitPointerDown: (lng, lat, options = {}) => {
      _emitDomPointer({
        target: canvas,
        type: "pointerdown",
        lng,
        lat,
        options,
      });
    },
  };
}

/** Emit window pointer available to map tool cluster callers. */
export function emitWindowPointer(
  type: "pointermove" | "pointerup" | "pointercancel",
  lng = 0,
  lat = 0,
  options: PointerOptions = {},
): void {
  window.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 0,
      buttons: type === "pointermove" ? 1 : 0,
      clientX: lng,
      clientY: lat,
      shiftKey: options.shiftKey ?? false,
      altKey: options.altKey ?? false,
    }),
  );
}

/** Dispatches a pointer event at overlay chrome in map-pixel coordinates. */
export function emitTargetPointer(
  target: EventTarget,
  type: "pointerdown" | "pointermove" | "pointerup",
  clientX: number,
  clientY: number,
  options: PointerOptions = {},
): void {
  _emitDomPointer({ target, type, lng: clientX, lat: clientY, options });
}
