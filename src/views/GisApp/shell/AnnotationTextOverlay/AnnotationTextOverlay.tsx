import { AnnotationTextEditor } from "@/views/GisApp/shell/AnnotationTextOverlay/AnnotationTextEditor";
import css from "@/views/GisApp/shell/AnnotationTextOverlay/AnnotationTextOverlay.module.css";
import { AnnotationTextSelectFrame } from "@/views/GisApp/shell/AnnotationTextOverlay/AnnotationTextSelectFrame";
import { useProjectedOverlayPoint } from "@/views/GisApp/shell/AnnotationTextOverlay/useProjectedOverlayPoint";
import type { TextFeature } from "@/views/GisApp/shell/AnnotationTextOverlay/useProjectedOverlayPoint";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { ReactNode } from "react";

type EditProps = {
  map: MapLibreMap;
  feature: TextFeature;
  mode?: "edit";
  onTextChange: (text: string) => void;
  onCommit: () => void;
};

type SelectProps = {
  map: MapLibreMap;
  feature: TextFeature;
  mode: "select";
  onMove: (coordinates: [number, number]) => void;
  onResize: (sizePx: number) => void;
  onStartEdit: () => void;
};

type Props = EditProps | SelectProps;

/**
 * In-place editor or select-mode move/resize chrome for one text annotation.
 */
export function AnnotationTextOverlay(props: Readonly<Props>): ReactNode {
  const point = useProjectedOverlayPoint(props.map, props.feature);
  if (props.mode === "select") {
    return (
      <div
        className={css.annotationTextOverlay}
        style={{
          left: point.x,
          top: point.y,
          color: props.feature.color,
          fontSize: props.feature.sizePx,
        }}
      >
        <AnnotationTextSelectFrame
          map={props.map}
          feature={props.feature}
          onMove={props.onMove}
          onResize={props.onResize}
          onStartEdit={props.onStartEdit}
        />
      </div>
    );
  }
  return (
    <AnnotationTextEditor
      map={props.map}
      feature={props.feature}
      onTextChange={props.onTextChange}
      onCommit={props.onCommit}
    />
  );
}
