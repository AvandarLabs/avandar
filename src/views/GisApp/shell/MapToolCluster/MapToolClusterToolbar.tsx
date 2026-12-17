import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { IconPointer } from "@tabler/icons-react";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import { AnnotateMapTool } from "@/views/GisApp/shell/MapToolCluster/AnnotateMapTool/AnnotateMapTool";
import { AreaMapTool } from "@/views/GisApp/shell/MapToolCluster/AreaMapTool";
import { BufferMapTool } from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/BufferMapTool";
import { EraseMapTool } from "@/views/GisApp/shell/MapToolCluster/EraseMapTool";
import { GoToMapTool } from "@/views/GisApp/shell/MapToolCluster/GoToMapTool/GoToMapTool";
import { IsochroneMapTool } from "@/views/GisApp/shell/MapToolCluster/IsochroneMapTool";
import css from "@/views/GisApp/shell/MapToolCluster/MapToolCluster.module.css";
import { MeasureMapTool } from "@/views/GisApp/shell/MapToolCluster/MeasureMapTool";
import { PanMapTool } from "@/views/GisApp/shell/MapToolCluster/PanMapTool";
import { PlaceMapTool } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/PlaceMapTool";
import { GIS_SKIP_TARGET_IDS } from "@/views/GisApp/shell/SkipLinks/SkipLinks.constants";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { MapBounds } from "@/views/GisApp/layers/getBoundsFromFeatureCollection/getBoundsFromFeatureCollection";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type {
  BufferConfirmOptions,
  FilterByBufferOptions,
} from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/BufferMapTool.types";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { ReactNode } from "react";

type Props = {
  mapToolMode: MapToolMode;
  onMapToolModeChange: (mode: MapToolMode) => void;
  selectedLayer?: MapLayer.T;
  onBufferConfirm: (options: BufferConfirmOptions) => MapLayer.Id | undefined;
  onFilterByBuffer: (options: FilterByBufferOptions) => void;
  layers?: readonly MapLayer.T[];
  featureCollections?: ReadonlyMap<MapLayer.Id, GeoJSON.FeatureCollection>;
  requestFitBounds: (bounds: MapBounds) => void;

  /** The "Add a place" tool's controller; the tool is hidden without it. */
  placeTool?: PlaceToolController;
};

function _renderPanTool({
  props,
  label,
}: {
  props: Readonly<Props>;
  label: string;
}): ReactNode {
  return (
    <PanMapTool
      label={label}
      icon={<IconPointer size={17} stroke={1.6} />}
      isPressed={props.mapToolMode.type === "pan"}
      onClick={() => {
        props.onMapToolModeChange({ type: "pan" });
      }}
    />
  );
}

/** Renders the ordered map tool buttons and unavailable slots. */
export function MapToolClusterToolbar(props: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const modeProps = {
    mapToolMode: props.mapToolMode,
    onMapToolModeChange: props.onMapToolModeChange,
  };
  const showIsochrone = isFlagEnabled(FeatureFlag.EnableGisIsochrone);
  return (
    <div
      className={css.mapToolCluster}
      id={GIS_SKIP_TARGET_IDS.toolCluster}
      role="toolbar"
      aria-label={i18n._(msg`Map tools`)}
      tabIndex={-1}
    >
      {_renderPanTool({ props, label: i18n._(msg`Pan and select`) })}
      <span className={css.mapToolClusterSeparator} aria-hidden />
      <AreaMapTool {...modeProps} />
      <MeasureMapTool {...modeProps} />
      <BufferMapTool
        selectedLayer={props.selectedLayer}
        layers={props.layers}
        onBufferConfirm={props.onBufferConfirm}
        onFilterByBuffer={props.onFilterByBuffer}
      />
      {props.placeTool ? <PlaceMapTool controller={props.placeTool} /> : null}
      {showIsochrone ? <IsochroneMapTool /> : null}
      <AnnotateMapTool {...modeProps} />
      <EraseMapTool {...modeProps} />
      <span className={css.mapToolClusterSeparator} aria-hidden />
      <GoToMapTool
        layers={props.layers}
        featureCollections={props.featureCollections}
        requestFitBounds={props.requestFitBounds}
        onAddPlaceAt={props.placeTool?.state.onPlacePicked}
      />
    </div>
  );
}
