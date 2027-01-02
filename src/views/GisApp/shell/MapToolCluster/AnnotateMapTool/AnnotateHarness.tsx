import { useEffect, useRef, useState } from "react";
import { vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { useMapToolGestures } from "@/views/GisApp/MapCanvas/useMapToolGestures/useMapToolGestures";
import { LayerList } from "@/views/GisApp/panels/LayerPanel/LayerList/LayerList";
import { AnnotateHarnessOverlays } from "@/views/GisApp/shell/MapToolCluster/AnnotateMapTool/AnnotateHarnessOverlays";
import { MapToolCluster } from "@/views/GisApp/shell/MapToolCluster/MapToolCluster";
import type { MapLayerViewState } from "@/views/GisApp/layers/MapLayerViewState.types";
import type { createFakeMap } from "@/views/GisApp/shell/MapToolCluster/AnnotateMapTool/annotateMapToolHarness";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { Dispatch, ReactNode, SetStateAction } from "react";

type TextAnnotation = Extract<AvaMapConfig.AnnotationFeature, { kind: "text" }>;

type Props = {
  fakeMap: ReturnType<typeof createFakeMap>;
  initialConfig?: AvaMapConfig.T;
  onConfigChange?: (config: AvaMapConfig.T) => void;
};

function _readyViewState(): MapLayerViewState {
  return {
    status: "ready",
    error: undefined,
    featureCount: 1,
    droppedRowCount: 0,
    drops: [],
    largestDropReason: undefined,
    filterCount: 0,
    onRetry: vi.fn(),
  };
}

function _replaceAnnotationInConfig({
  current,
  nextFeature,
}: Readonly<{
  current: AvaMapConfig.T;
  nextFeature: AvaMapConfig.AnnotationFeature;
}>): AvaMapConfig.T {
  return {
    ...current,
    annotations: {
      ...current.annotations,
      features: current.annotations.features.map((feature) => {
        return feature.id === nextFeature.id ? nextFeature : feature;
      }),
    },
  };
}

function useNotifyConfigChange({
  config,
  onConfigChange,
}: Readonly<{
  config: AvaMapConfig.T;
  onConfigChange: ((config: AvaMapConfig.T) => void) | undefined;
}>): void {
  const onConfigChangeRef = useRef(onConfigChange);
  onConfigChangeRef.current = onConfigChange;
  const isFirstRef = useRef(true);
  useEffect(
    function reportConfigChange() {
      if (isFirstRef.current) {
        isFirstRef.current = false;
        return;
      }
      onConfigChangeRef.current?.(config);
    },
    [config],
  );
}

function _renderHarnessLayerList(config: AvaMapConfig.T): ReactNode {
  const dataLayer = config.layers[0];
  return (
    <LayerList
      rows={AvaMapConfig.toStackOrder(config)}
      viewStates={
        dataLayer ? new Map([[dataLayer.id, _readyViewState()]]) : new Map()
      }
      selectedLayerId={undefined}
      isAnnotationRowSelected
      annotations={config.annotations}
      annotationsZIndex={config.annotationsZIndex}
      onStackOrderChange={vi.fn()}
      onSelectLayer={vi.fn()}
      onSelectAnnotationRow={vi.fn()}
      onToggleLayerVisible={vi.fn()}
      onToggleAnnotationsVisible={vi.fn()}
      onMoveAnnotationsByOffset={vi.fn()}
      onRenameLayer={vi.fn()}
      onDuplicateLayer={vi.fn()}
      onZoomToLayer={vi.fn()}
      onDeleteLayer={vi.fn()}
    />
  );
}

function _findTextFeature({
  config,
  featureId,
}: Readonly<{
  config: AvaMapConfig.T;
  featureId: AvaMapConfig.AnnotationFeatureId | undefined;
}>): TextAnnotation | undefined {
  const feature = config.annotations.features.find((item) => {
    return item.id === featureId && item.kind === "text";
  });
  return feature?.kind === "text" ? feature : undefined;
}

type AnnotateHarnessState = {
  config: AvaMapConfig.T;
  setConfig: Dispatch<SetStateAction<AvaMapConfig.T>>;
  mapToolMode: MapToolMode;
  setMapToolMode: Dispatch<SetStateAction<MapToolMode>>;
  setSelectedFeatureId: Dispatch<
    SetStateAction<AvaMapConfig.AnnotationFeatureId | undefined>
  >;
  editingFeature: TextAnnotation | undefined;
  setEditingTextFeatureId: Dispatch<
    SetStateAction<AvaMapConfig.AnnotationFeatureId | undefined>
  >;
  gestures: ReturnType<typeof useMapToolGestures>;
  selectedFeature: AvaMapConfig.AnnotationFeature | undefined;
};

function useAnnotateHarnessState(props: Readonly<Props>): AnnotateHarnessState {
  const [config, setConfig] = useState(
    props.initialConfig ?? AvaMapConfig.makeEmpty(),
  );
  const [mapToolMode, setMapToolMode] = useState<MapToolMode>({ type: "pan" });
  const [selectedFeatureId, setSelectedFeatureId] = useState<
    AvaMapConfig.AnnotationFeatureId | undefined
  >();
  const [editingTextFeatureId, setEditingTextFeatureId] = useState<
    AvaMapConfig.AnnotationFeatureId | undefined
  >();
  const mapRef = useRef(props.fakeMap.map);
  useNotifyConfigChange({ config, onConfigChange: props.onConfigChange });
  const gestures = useMapToolGestures({
    mapRef,
    mapToolMode,
    onMapToolModeChange: setMapToolMode,
    updateConfig: setConfig,
    onEditingTextFeatureIdChange: setEditingTextFeatureId,
  });
  const activeId = selectedFeatureId ?? gestures.lastCreatedAnnotationId;
  const selectedFeature = config.annotations.features.find((feature) => {
    return feature.id === activeId;
  });
  return {
    config,
    setConfig,
    mapToolMode,
    setMapToolMode,
    setSelectedFeatureId,
    editingFeature: _findTextFeature({
      config,
      featureId: editingTextFeatureId,
    }),
    setEditingTextFeatureId,
    gestures,
    selectedFeature,
  };
}

/** Shared map-tool harness for AnnotateMapTool tests. */
export function AnnotateHarness(props: Readonly<Props>): ReactNode {
  const state = useAnnotateHarnessState(props);
  return (
    <>
      <MapToolCluster
        mapToolMode={state.mapToolMode}
        onMapToolModeChange={state.setMapToolMode}
      />
      {_renderHarnessLayerList(state.config)}
      <span data-testid="aoi-in-progress">
        {JSON.stringify(state.gestures.inProgressVertices)}
      </span>
      <span data-testid="annotation-preview">
        {JSON.stringify(state.gestures.annotationPreviewVertices)}
      </span>
      <AnnotateHarnessOverlays
        map={props.fakeMap.map}
        isAnnotationsVisible={state.config.annotations.isVisible}
        editingFeature={state.editingFeature}
        selectedFeature={state.selectedFeature}
        onReplaceFeature={(nextFeature) => {
          state.setConfig((current) => {
            return _replaceAnnotationInConfig({ current, nextFeature });
          });
        }}
        onEditingTextFeatureIdChange={state.setEditingTextFeatureId}
        onDeleteFeature={(featureId) => {
          state.setConfig((current) => {
            return AvaMapConfig.withoutAnnotationFeature({
              config: current,
              featureId,
            });
          });
          state.setSelectedFeatureId(undefined);
        }}
      />
    </>
  );
}
