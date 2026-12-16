import { AnnotationTextOverlay } from "@/views/GisApp/shell/AnnotationTextOverlay/AnnotationTextOverlay";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode } from "react";

type Props = { app: GisAppState };

function _replaceAnnotationFeature(
  app: GisAppState,
  nextFeature: AvaMapConfig.AnnotationFeature,
): void {
  app.updateConfig((current) => {
    return {
      ...current,
      annotations: {
        ...current.annotations,
        features: current.annotations.features.map((item) => {
          return item.id === nextFeature.id ? nextFeature : item;
        }),
      },
    };
  });
}

/** Renders the inline editor or selection handles for map text annotations. */
export function GisAppAnnotationTextOverlay({
  app,
}: Readonly<Props>): ReactNode {
  const map = app.mapInstance.mapRef.current;
  const target = app.annotationTextOverlayTarget;
  if (!map || !target) {
    return null;
  }
  const feature = target.feature;
  if (target.mode === "edit") {
    return (
      <AnnotationTextOverlay
        map={map}
        feature={feature}
        onTextChange={(text) => {
          _replaceAnnotationFeature(app, { ...feature, text });
        }}
        onCommit={() => {
          app.setEditingTextFeatureId(undefined);
        }}
      />
    );
  }
  return (
    <AnnotationTextOverlay
      map={map}
      feature={feature}
      mode="select"
      onMove={(coordinates) => {
        _replaceAnnotationFeature(app, {
          ...feature,
          geometry: { type: "Point", coordinates },
        });
      }}
      onResize={(sizePx) => {
        _replaceAnnotationFeature(app, { ...feature, sizePx });
      }}
      onStartEdit={() => {
        app.setEditingTextFeatureId(feature.id);
      }}
    />
  );
}
