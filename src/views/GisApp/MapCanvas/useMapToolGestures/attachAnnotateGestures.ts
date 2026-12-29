import { match } from "ts-pattern";
import {
  attachEscapeAndCleanup,
  clearVertices,
  commitFeature,
  pointerEventToVertex,
  previewVertices,
} from "@/views/GisApp/MapCanvas/useMapToolGestures/attachAnnotateGestureHelpers";
import { attachAreaDrawGestures } from "@/views/GisApp/MapCanvas/useMapToolGestures/attachAreaDrawGestures";
import {
  makeAreaAnnotationFeature,
  makeArrowAnnotationFeature,
  makeFreehandAnnotationFeature,
  makeTextAnnotationFeature,
} from "@/views/GisApp/tools/makeAnnotationFeatureHelpers";
import { MAP_TOOL_DRAG_THRESHOLD_PX } from "@/views/GisApp/tools/MapToolGesture.constants";
import type {
  AnnotateGestureCallbacks,
  Vertex,
} from "@/views/GisApp/MapCanvas/useMapToolGestures/attachAnnotateGestureHelpers";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { Map as MapLibreMap, MapMouseEvent } from "maplibre-gl";

function _lngLatToVertex(lngLat: { lng: number; lat: number }): Vertex {
  return [lngLat.lng, lngLat.lat];
}

function _attachTextGestures({
  map,
  callbacks,
}: {
  map: MapLibreMap;
  callbacks: AnnotateGestureCallbacks;
}): () => void {
  const onClick = (event: MapMouseEvent): void => {
    const feature = makeTextAnnotationFeature(
      _lngLatToVertex(event.lngLat),
      callbacks.textPlaceholder,
    );
    commitFeature({ feature, callbacks });
    callbacks.onEditingTextFeatureIdChange(feature.id);
    callbacks.onMapToolModeChange({ type: "pan" });
  };
  map.on("click", onClick);
  return attachEscapeAndCleanup({
    callbacks,
    detachMap: () => {
      map.off("click", onClick);
    },
  });
}

type ArrowStroke = {
  didDrag: boolean;
  isPointerDown: boolean;
  start: Vertex | undefined;
  startPx: { x: number; y: number } | undefined;
};

function _beginArrowStroke({
  map,
  event,
  stroke,
  callbacks,
}: {
  map: MapLibreMap;
  event: PointerEvent;
  stroke: ArrowStroke;
  callbacks: AnnotateGestureCallbacks;
}): void {
  if (event.button !== 0 || event.altKey) {
    return;
  }
  const start = pointerEventToVertex({ map, event });
  stroke.isPointerDown = true;
  stroke.didDrag = false;
  stroke.start = start;
  stroke.startPx = { x: event.clientX, y: event.clientY };
  clearVertices(callbacks);
  previewVertices({ vertices: [start], callbacks });
}

function _updateArrowStroke({
  map,
  event,
  stroke,
  callbacks,
}: {
  map: MapLibreMap;
  event: PointerEvent;
  stroke: ArrowStroke;
  callbacks: AnnotateGestureCallbacks;
}): void {
  if (!stroke.isPointerDown || !stroke.start || !stroke.startPx) {
    return;
  }
  const dx = event.clientX - stroke.startPx.x;
  const dy = event.clientY - stroke.startPx.y;
  if (!stroke.didDrag && Math.hypot(dx, dy) < MAP_TOOL_DRAG_THRESHOLD_PX) {
    return;
  }
  stroke.didDrag = true;
  const end = pointerEventToVertex({ map, event });
  previewVertices({ vertices: [stroke.start, end], callbacks });
}

function _finishArrowStroke({
  stroke,
  callbacks,
}: {
  stroke: ArrowStroke;
  callbacks: AnnotateGestureCallbacks;
}): void {
  if (!stroke.isPointerDown) {
    return;
  }
  stroke.isPointerDown = false;
  const start = stroke.start;
  const end = callbacks.verticesRef.current[1];
  if (!stroke.didDrag || !start || !end) {
    clearVertices(callbacks);
    return;
  }
  commitFeature({
    feature: makeArrowAnnotationFeature(start, end),
    callbacks,
  });
}

function _cancelArrowStroke({
  stroke,
  callbacks,
}: {
  stroke: ArrowStroke;
  callbacks: AnnotateGestureCallbacks;
}): void {
  if (!stroke.isPointerDown) {
    return;
  }
  stroke.isPointerDown = false;
  clearVertices(callbacks);
}

function _attachArrowGestures({
  map,
  callbacks,
}: {
  map: MapLibreMap;
  callbacks: AnnotateGestureCallbacks;
}): () => void {
  const stroke: ArrowStroke = {
    didDrag: false,
    isPointerDown: false,
    start: undefined,
    startPx: undefined,
  };
  const canvas = map.getCanvas();
  const onPointerDown = (event: PointerEvent): void => {
    _beginArrowStroke({ map, event, stroke, callbacks });
  };
  const onPointerMove = (event: PointerEvent): void => {
    _updateArrowStroke({ map, event, stroke, callbacks });
  };
  const onPointerUp = (): void => {
    _finishArrowStroke({ stroke, callbacks });
  };
  const onPointerCancel = (): void => {
    _cancelArrowStroke({ stroke, callbacks });
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  return attachEscapeAndCleanup({
    callbacks,
    detachMap: () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    },
  });
}

function _appendPointerVertex({
  map,
  event,
  callbacks,
}: {
  map: MapLibreMap;
  event: PointerEvent;
  callbacks: AnnotateGestureCallbacks;
}): Vertex[] {
  const nextVertices = [
    ...callbacks.verticesRef.current,
    pointerEventToVertex({ map, event }),
  ];
  callbacks.verticesRef.current = nextVertices;
  callbacks.setVertices(nextVertices);
  return nextVertices;
}

function _finishFreehandStroke({
  drawing,
  callbacks,
}: {
  drawing: { isPointerDown: boolean };
  callbacks: AnnotateGestureCallbacks;
}): void {
  if (!drawing.isPointerDown) {
    return;
  }
  drawing.isPointerDown = false;
  const vertices = callbacks.verticesRef.current;
  if (vertices.length < 2) {
    clearVertices(callbacks);
    return;
  }
  commitFeature({
    feature: makeFreehandAnnotationFeature(vertices),
    callbacks,
  });
}

function _cancelFreehandStroke({
  drawing,
  callbacks,
}: {
  drawing: { isPointerDown: boolean };
  callbacks: AnnotateGestureCallbacks;
}): void {
  if (!drawing.isPointerDown) {
    return;
  }
  drawing.isPointerDown = false;
  clearVertices(callbacks);
}

function _attachFreehandGestures({
  map,
  callbacks,
}: {
  map: MapLibreMap;
  callbacks: AnnotateGestureCallbacks;
}): () => void {
  const drawing = { isPointerDown: false };
  const canvas = map.getCanvas();
  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    drawing.isPointerDown = true;
    clearVertices(callbacks);
    _appendPointerVertex({ map, event, callbacks });
  };
  const onPointerMove = (event: PointerEvent): void => {
    if (!drawing.isPointerDown) {
      return;
    }
    _appendPointerVertex({ map, event, callbacks });
  };
  const onPointerUp = (): void => {
    _finishFreehandStroke({ drawing, callbacks });
  };
  const onPointerCancel = (): void => {
    _cancelFreehandStroke({ drawing, callbacks });
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  return attachEscapeAndCleanup({
    callbacks,
    detachMap: () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    },
  });
}

function _attachAreaGestures({
  map,
  callbacks,
}: {
  map: MapLibreMap;
  callbacks: AnnotateGestureCallbacks;
}): () => void {
  return attachAreaDrawGestures(map, {
    invalidRingMessage: callbacks.invalidRingMessage,
    onInvalidRing: callbacks.onInvalidRing,
    onMapToolModeChange: callbacks.onMapToolModeChange,
    setVertices: callbacks.setVertices,
    verticesRef: callbacks.verticesRef,
    commitRing: (ring) => {
      commitFeature({
        feature: makeAreaAnnotationFeature(ring),
        callbacks,
      });
    },
  });
}

/**
 * Registers annotation drawing gestures for the selected kind and returns a
 * cleanup function.
 * Use it, for example, when enabling an annotation tool on a map.
 */
export function attachAnnotateGestures(
  map: MapLibreMap,
  kind: Extract<MapToolMode, { type: "annotate" }>["kind"],
  callbacks: AnnotateGestureCallbacks,
): () => void {
  return match(kind)
    .with("text", () => {
      return _attachTextGestures({ map, callbacks });
    })
    .with("arrow", () => {
      return _attachArrowGestures({ map, callbacks });
    })
    .with("freehand", () => {
      return _attachFreehandGestures({ map, callbacks });
    })
    .with("area", () => {
      return _attachAreaGestures({ map, callbacks });
    })
    .exhaustive();
}
