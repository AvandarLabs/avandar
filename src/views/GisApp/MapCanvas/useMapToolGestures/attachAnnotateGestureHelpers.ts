import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Dispatch, SetStateAction } from "react";

/** A map position as `[longitude, latitude]`. */
export type Vertex = [number, number];

/**
 * The callbacks `useMapToolGestures` hands to the annotate gesture helpers so
 * they can change the map tool, the edited text feature and the drawing state.
 */
export type AnnotateGestureCallbacks = {
  invalidRingMessage: string;
  onEditingTextFeatureIdChange: (
    featureId: AvaMapConfig.AnnotationFeatureId | undefined,
  ) => void;
  onInvalidRing: Dispatch<SetStateAction<string | undefined>>;
  onMapToolModeChange: (mode: MapToolMode) => void;
  setLastCreatedAnnotationId: Dispatch<
    SetStateAction<AvaMapConfig.AnnotationFeatureId | undefined>
  >;
  setVertices: Dispatch<SetStateAction<Vertex[]>>;
  textPlaceholder: string;
  updateConfig: (update: (current: AvaMapConfig.T) => AvaMapConfig.T) => void;
  verticesRef: { current: Vertex[] };
};

function _isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

/** Empties the in-progress vertices and clears any invalid-ring message. */
export function clearVertices(callbacks: AnnotateGestureCallbacks): void {
  callbacks.verticesRef.current = [];
  callbacks.setVertices([]);
  callbacks.onInvalidRing(undefined);
}

/** Adds the finished feature to the map config and clears the drawing. */
export function commitFeature({
  feature,
  callbacks,
}: {
  feature: AvaMapConfig.AnnotationFeature;
  callbacks: AnnotateGestureCallbacks;
}): void {
  callbacks.updateConfig((current) => {
    return AvaMapConfig.withAnnotationFeature({ config: current, feature });
  });
  callbacks.setLastCreatedAnnotationId(feature.id);
  clearVertices(callbacks);
}

/**
 * Listens for Escape on the window to return to pan. The returned cleanup
 * removes that listener and then runs `detachMap`.
 */
export function attachEscapeAndCleanup({
  callbacks,
  detachMap,
}: {
  callbacks: AnnotateGestureCallbacks;
  detachMap: () => void;
}): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (_isTypingTarget(event.target)) {
      return;
    }
    if (event.key === "Escape") {
      callbacks.onMapToolModeChange({ type: "pan" });
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => {
    detachMap();
    window.removeEventListener("keydown", onKeyDown);
  };
}

/** Replaces the in-progress vertices with `vertices`. */
export function previewVertices({
  vertices,
  callbacks,
}: {
  vertices: Vertex[];
  callbacks: AnnotateGestureCallbacks;
}): void {
  callbacks.verticesRef.current = vertices;
  callbacks.setVertices(vertices);
}

/** Projects a pointer event's client position onto the map as a vertex. */
export function pointerEventToVertex({
  map,
  event,
}: {
  map: MapLibreMap;
  event: PointerEvent;
}): Vertex {
  const rect = map.getCanvas().getBoundingClientRect();
  const lngLat = map.unproject([
    event.clientX - rect.left,
    event.clientY - rect.top,
  ]);
  return [lngLat.lng, lngLat.lat];
}
