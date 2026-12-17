import { AnnotationTextOverlay } from "@/views/GisApp/shell/AnnotationTextOverlay/AnnotationTextOverlay";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { TextFeature } from "@/views/GisApp/shell/AnnotationTextOverlay/useProjectedOverlayPoint";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { ReactNode } from "react";

type Props = { app: GisAppState };

function _replaceAnnotationFeature({
  app,
  nextFeature,
}: {
  app: GisAppState;
  nextFeature: AvaMapConfig.AnnotationFeature;
}): void {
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

/** The inline text editor for an annotation that is being typed into. */
function _renderTextEditor({
  app,
  map,
  feature,
}: {
  app: GisAppState;
  map: MapLibreMap;
  feature: TextFeature;
}): ReactNode {
  return (
    <AnnotationTextOverlay
      map={map}
      feature={feature}
      onTextChange={(text) => {
        _replaceAnnotationFeature({
          app,
          nextFeature: { ...feature, text },
        });
      }}
      onCommit={() => {
        app.setEditingTextFeatureId(undefined);
      }}
    />
  );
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
    return _renderTextEditor({ app, map, feature });
  }
  return (
    <AnnotationTextOverlay
      map={map}
      feature={feature}
      mode="select"
      onMove={(coordinates) => {
        _replaceAnnotationFeature({
          app,
          nextFeature: {
            ...feature,
            geometry: { type: "Point", coordinates },
          },
        });
      }}
      onResize={(sizePx) => {
        _replaceAnnotationFeature({
          app,
          nextFeature: { ...feature, sizePx },
        });
      }}
      onStartEdit={() => {
        app.setEditingTextFeatureId(feature.id);
      }}
    />
  );
}
