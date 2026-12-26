import { noop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState } from "react";
import { match } from "ts-pattern";
import { attachAnnotateGestures } from "@/views/GisApp/MapCanvas/useMapToolGestures/attachAnnotateGestures";
import { attachEraseGestures } from "@/views/GisApp/MapCanvas/useMapToolGestures/attachEraseGestures";
import { attachPlaceGestures } from "@/views/GisApp/MapCanvas/useMapToolGestures/attachPlaceGestures/attachPlaceGestures";
import {
  attachAoiGestures,
  attachMeasureGestures,
} from "@/views/GisApp/MapCanvas/useMapToolGestures/attachRingGestures";
import { useMapPanPolicy } from "@/views/GisApp/MapCanvas/useMapToolGestures/useMapPanPolicy";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { PlaceCoordinate } from "@/clients/places/places.types";
import type {
  AoiGestureCallbacks,
  MeasureGestureCallbacks,
} from "@/views/GisApp/MapCanvas/useMapToolGestures/attachRingGestures";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Dispatch, RefObject, SetStateAction } from "react";

type Vertex = [number, number];

type Options = {
  mapRef: RefObject<MapLibreMap | undefined>;
  mapToolMode: MapToolMode;
  onMapToolModeChange: (mode: MapToolMode) => void;
  updateConfig: (update: (current: AvaMapConfig.T) => AvaMapConfig.T) => void;
  onEditingTextFeatureIdChange?: (
    featureId: AvaMapConfig.AnnotationFeatureId | undefined,
  ) => void;
  /** Receives the point the place tool's click picked. */
  onPlacePicked?: (coordinate: PlaceCoordinate) => void;
};

type AnnotateIdSetter = Dispatch<
  SetStateAction<AvaMapConfig.AnnotationFeatureId | undefined>
>;

type AttachGesturesOptions = {
  map: MapLibreMap;
  mapToolMode: MapToolMode;
  aoiCallbacks: AoiGestureCallbacks;
  measureCallbacks: MeasureGestureCallbacks;
  annotate: {
    setLastCreatedAnnotationId: AnnotateIdSetter;
    onEditingTextFeatureIdChange: (
      featureId: AvaMapConfig.AnnotationFeatureId | undefined,
    ) => void;
    textPlaceholder: string;
  };
  onPlacePicked: (coordinate: PlaceCoordinate) => void;
};

function _attachGesturesForMode(
  options: Readonly<AttachGesturesOptions>,
): (() => void) | undefined {
  const { map, aoiCallbacks, measureCallbacks, annotate, onPlacePicked } =
    options;
  return match(options.mapToolMode)
    .with({ type: "aoi" }, () => {
      return attachAoiGestures(map, aoiCallbacks);
    })
    .with({ type: "measure" }, () => {
      return attachMeasureGestures(map, measureCallbacks);
    })
    .with({ type: "annotate" }, (mode) => {
      return attachAnnotateGestures(map, mode.kind, {
        ...aoiCallbacks,
        ...annotate,
      });
    })
    .with({ type: "pan" }, { type: "buffer" }, { type: "goto" }, () => {
      return undefined;
    })
    .with({ type: "place" }, () => {
      return attachPlaceGestures(map, {
        onPlacePicked,
        onMapToolModeChange: aoiCallbacks.onMapToolModeChange,
      });
    })
    .with({ type: "erase" }, () => {
      return attachEraseGestures(map, {
        onMapToolModeChange: aoiCallbacks.onMapToolModeChange,
        updateConfig: aoiCallbacks.updateConfig,
      });
    })
    .exhaustive();
}

function _toolKey(mapToolMode: MapToolMode): string {
  return mapToolMode.type === "annotate"
    ? `annotate:${mapToolMode.kind}`
    : mapToolMode.type;
}

type VertexReset = {
  toolKey: string;
  vertexToolKey: string;
  setVertexToolKey: Dispatch<SetStateAction<string>>;
  setVertices: Dispatch<SetStateAction<Vertex[]>>;
  setInvalidRingStatus: Dispatch<SetStateAction<string | undefined>>;
  verticesRef: { current: Vertex[] };
};

function _resetVerticesForToolChange(options: VertexReset): void {
  if (options.vertexToolKey === options.toolKey) {
    return;
  }
  options.setVertexToolKey(options.toolKey);
  options.setVertices([]);
  options.setInvalidRingStatus(undefined);
  options.verticesRef.current = [];
}

type RegisterToolGesturesOptions = {
  mapRef: Options["mapRef"];
  mapToolMode: MapToolMode;
  onMapToolModeChange: Options["onMapToolModeChange"];
  updateConfig: Options["updateConfig"];
  invalidRingMessage: string;
  setInvalidRingStatus: Dispatch<SetStateAction<string | undefined>>;
  setLastCreatedAnnotationId: AnnotateIdSetter;
  setVertices: Dispatch<SetStateAction<Vertex[]>>;
  verticesRef: { current: Vertex[] };
  textPlaceholder: string;
  onEditingTextFeatureIdChange: (
    featureId: AvaMapConfig.AnnotationFeatureId | undefined,
  ) => void;
  onPlacePicked: (coordinate: PlaceCoordinate) => void;
};

function useGestureAttachInputs(
  options: Readonly<RegisterToolGesturesOptions>,
): Omit<AttachGesturesOptions, "map"> {
  const { mapToolMode, onMapToolModeChange, updateConfig } = options;
  const { invalidRingMessage, setInvalidRingStatus, setVertices, verticesRef } =
    options;
  const { setLastCreatedAnnotationId, textPlaceholder } = options;
  const { onEditingTextFeatureIdChange, onPlacePicked } = options;
  return useMemo(() => {
    return {
      mapToolMode,
      aoiCallbacks: {
        invalidRingMessage,
        onInvalidRing: setInvalidRingStatus,
        onMapToolModeChange,
        setVertices,
        updateConfig,
        verticesRef,
      },
      measureCallbacks: { onMapToolModeChange, setVertices, verticesRef },
      annotate: {
        setLastCreatedAnnotationId,
        onEditingTextFeatureIdChange,
        textPlaceholder,
      },
      onPlacePicked,
    };
  }, [
    invalidRingMessage,
    mapToolMode,
    onEditingTextFeatureIdChange,
    onMapToolModeChange,
    onPlacePicked,
    setInvalidRingStatus,
    setLastCreatedAnnotationId,
    setVertices,
    textPlaceholder,
    updateConfig,
    verticesRef,
  ]);
}

function useRegisterToolGestures(options: RegisterToolGesturesOptions): void {
  const { mapRef } = options;
  const attachInputs = useGestureAttachInputs(options);
  useEffect(
    function registerToolGestures() {
      const map = mapRef.current;
      if (!map) {
        return undefined;
      }
      return _attachGesturesForMode({ map, ...attachInputs });
    },
    [attachInputs, mapRef],
  );
}

function _inProgressVerticesForMode({
  mapToolMode,
  vertices,
}: {
  mapToolMode: MapToolMode;
  vertices: readonly Vertex[];
}): readonly Vertex[] {
  if (mapToolMode.type === "aoi") {
    return vertices;
  }
  return [];
}

function _annotationPreviewVerticesForMode({
  mapToolMode,
  vertices,
}: {
  mapToolMode: MapToolMode;
  vertices: readonly Vertex[];
}): readonly Vertex[] {
  if (mapToolMode.type !== "annotate") {
    return [];
  }
  if (
    mapToolMode.kind === "area" ||
    mapToolMode.kind === "freehand" ||
    mapToolMode.kind === "arrow"
  ) {
    return vertices;
  }
  return [];
}

type GestureResult = {
  inProgressVertices: readonly Vertex[];
  annotationPreviewVertices: readonly Vertex[];
  measureVertices: readonly Vertex[];
  invalidRingStatus: string | undefined;
  lastCreatedAnnotationId: AvaMapConfig.AnnotationFeatureId | undefined;
};

type ToolVertexState = {
  vertices: Vertex[];
  setVertices: Dispatch<SetStateAction<Vertex[]>>;
  invalidRingStatus: string | undefined;
  setInvalidRingStatus: Dispatch<SetStateAction<string | undefined>>;
  lastCreatedAnnotationId: AvaMapConfig.AnnotationFeatureId | undefined;
  setLastCreatedAnnotationId: Dispatch<
    SetStateAction<AvaMapConfig.AnnotationFeatureId | undefined>
  >;
  verticesRef: RefObject<Vertex[]>;
};

function useToolVertexState(mapToolMode: MapToolMode): ToolVertexState {
  const [vertices, setVertices] = useState<Vertex[]>([]);
  const [invalidRingStatus, setInvalidRingStatus] = useState<string>();
  const [vertexToolKey, setVertexToolKey] = useState(() => {
    return _toolKey(mapToolMode);
  });
  const [lastCreatedAnnotationId, setLastCreatedAnnotationId] =
    useState<AvaMapConfig.AnnotationFeatureId>();
  const verticesRef = useRef<Vertex[]>([]);
  _resetVerticesForToolChange({
    toolKey: _toolKey(mapToolMode),
    vertexToolKey,
    setVertexToolKey,
    setVertices,
    setInvalidRingStatus,
    verticesRef,
  });
  return {
    vertices,
    setVertices,
    invalidRingStatus,
    setInvalidRingStatus,
    lastCreatedAnnotationId,
    setLastCreatedAnnotationId,
    verticesRef,
  };
}

/**
 * Connects the active map tool to map gestures and returns its preview
 * vertices, invalid ring status, and last created annotation ID.
 * Use it, for example, to support drawing and measuring on a map canvas.
 */
export function useMapToolGestures(options: Options): GestureResult {
  const { mapRef, mapToolMode, onMapToolModeChange, updateConfig } = options;
  const { t } = useLingui();
  const state = useToolVertexState(mapToolMode);
  useMapPanPolicy({ mapRef, mapToolMode });
  useRegisterToolGestures({
    mapRef,
    mapToolMode,
    onMapToolModeChange,
    updateConfig,
    invalidRingMessage: t`Close a valid ring that does not cross itself.`,
    setInvalidRingStatus: state.setInvalidRingStatus,
    setLastCreatedAnnotationId: state.setLastCreatedAnnotationId,
    setVertices: state.setVertices,
    verticesRef: state.verticesRef,
    textPlaceholder: t`Enter your text here`,
    onEditingTextFeatureIdChange: options.onEditingTextFeatureIdChange ?? noop,
    onPlacePicked: options.onPlacePicked ?? noop,
  });
  return {
    inProgressVertices: _inProgressVerticesForMode({
      mapToolMode,
      vertices: state.vertices,
    }),
    annotationPreviewVertices: _annotationPreviewVerticesForMode({
      mapToolMode,
      vertices: state.vertices,
    }),
    measureVertices: mapToolMode.type === "measure" ? state.vertices : [],
    invalidRingStatus: state.invalidRingStatus,
    lastCreatedAnnotationId: state.lastCreatedAnnotationId,
  };
}
