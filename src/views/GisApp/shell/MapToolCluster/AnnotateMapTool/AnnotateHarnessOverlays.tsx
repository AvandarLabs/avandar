import { AnnotationFeatureInspector } from "@/views/GisApp/panels/LayerInspector/AnnotationFeatureInspector/AnnotationFeatureInspector";
import { AnnotationTextOverlay } from "@/views/GisApp/shell/AnnotationTextOverlay/AnnotationTextOverlay";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { ReactNode } from "react";

type TextAnnotation = Extract<AvaMapConfig.AnnotationFeature, { kind: "text" }>;

type Props = {
  map: MapLibreMap;
  isAnnotationsVisible: boolean;
  editingFeature: TextAnnotation | undefined;
  selectedFeature: AvaMapConfig.AnnotationFeature | undefined;
  onReplaceFeature: (feature: AvaMapConfig.AnnotationFeature) => void;
  onEditingTextFeatureIdChange: (
    id: AvaMapConfig.AnnotationFeatureId | undefined,
  ) => void;
  onDeleteFeature: (featureId: AvaMapConfig.AnnotationFeatureId) => void;
};

function _renderTextOverlay(props: Readonly<Props>): ReactNode {
  const { map, editingFeature, selectedFeature, onReplaceFeature } = props;
  if (editingFeature) {
    return (
      <AnnotationTextOverlay
        map={map}
        feature={editingFeature}
        onTextChange={(text) => {
          onReplaceFeature({ ...editingFeature, text });
        }}
        onCommit={() => {
          props.onEditingTextFeatureIdChange(undefined);
        }}
      />
    );
  }
  if (selectedFeature?.kind !== "text") {
    return null;
  }
  return (
    <AnnotationTextOverlay
      map={map}
      feature={selectedFeature}
      mode="select"
      onMove={(coordinates) => {
        onReplaceFeature({
          ...selectedFeature,
          geometry: { type: "Point", coordinates },
        });
      }}
      onResize={(sizePx) => {
        onReplaceFeature({ ...selectedFeature, sizePx });
      }}
      onStartEdit={() => {
        props.onEditingTextFeatureIdChange(selectedFeature.id);
      }}
    />
  );
}

/** Text overlay and inspector rendered inside AnnotateHarness tests. */
export function AnnotateHarnessOverlays(props: Readonly<Props>): ReactNode {
  const { selectedFeature, isAnnotationsVisible } = props;
  return (
    <>
      {_renderTextOverlay(props)}
      {selectedFeature && isAnnotationsVisible ? (
        <AnnotationFeatureInspector
          feature={selectedFeature}
          onFeatureChange={props.onReplaceFeature}
          onDelete={() => {
            props.onDeleteFeature(selectedFeature.id);
          }}
        />
      ) : null}
    </>
  );
}
