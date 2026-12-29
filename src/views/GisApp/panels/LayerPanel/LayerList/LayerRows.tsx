import { match } from "ts-pattern";
import { AnnotationLayerRow } from "@/views/GisApp/panels/LayerPanel/AnnotationLayerRow/AnnotationLayerRow";
import { LayerRow } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerRow";
import { makeStackOrderFromLayerMove } from "@/views/GisApp/panels/LayerPanel/makeStackOrderFromLayerMove/makeStackOrderFromLayerMove";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { MapLayerViewState } from "@/views/GisApp/layers/MapLayerViewState.types";
import type { LayerPanelItem } from "@/views/GisApp/panels/LayerPanel/LayerList/makeLayerPanelItemsFromRows";
import type { ReactNode } from "react";

type Props = {
  items: readonly LayerPanelItem[];
  rowIds: readonly MapLayer.Id[];
  viewStates: ReadonlyMap<MapLayer.Id, MapLayerViewState>;
  selectedLayerId: MapLayer.Id | undefined;
  annotations?: AvaMapConfig.AnnotationLayer;
  isAnnotationRowSelected: boolean;
  onStackOrderChange: (ids: readonly MapLayer.Id[]) => void;
  onSelectLayer: (id: MapLayer.Id) => void;
  onSelectAnnotationRow: () => void;
  onToggleLayerVisible: (id: MapLayer.Id) => void;
  onToggleAnnotationsVisible: () => void;
  onMoveAnnotationsByOffset: (offset: -1 | 1) => void;
  onRenameLayer: (id: MapLayer.Id) => void;
  onDuplicateLayer: (id: MapLayer.Id) => void;
  onZoomToLayer: (id: MapLayer.Id) => void;
  onDeleteLayer: (id: MapLayer.Id) => void;
  onOpenFeatureList?: (id: MapLayer.Id) => void;
};

function _renderLayerRow({
  layer,
  props,
}: Readonly<{ layer: MapLayer.T; props: Props }>): ReactNode {
  const viewState = props.viewStates.get(layer.id);
  if (!viewState) {
    return null;
  }
  const bind = (handler: (id: MapLayer.Id) => void) => {
    return () => {
      handler(layer.id);
    };
  };
  return (
    <LayerRow
      key={layer.id}
      layer={layer}
      viewState={viewState}
      rowIndex={props.rowIds.indexOf(layer.id)}
      isSelected={layer.id === props.selectedLayerId}
      onSelect={bind(props.onSelectLayer)}
      onToggleVisible={bind(props.onToggleLayerVisible)}
      onRename={bind(props.onRenameLayer)}
      onDuplicate={bind(props.onDuplicateLayer)}
      onZoomToLayer={bind(props.onZoomToLayer)}
      onDelete={bind(props.onDeleteLayer)}
      onOpenFeatureList={
        props.onOpenFeatureList ? bind(props.onOpenFeatureList) : undefined
      }
      onMoveByOffset={(offset) => {
        props.onStackOrderChange(
          makeStackOrderFromLayerMove({
            orderedLayerIds: props.rowIds,
            layerId: layer.id,
            offset,
          }),
        );
      }}
    />
  );
}

/** Maps layer state and actions into ordered layer and annotation rows. */
export function LayerRows(props: Readonly<Props>): ReactNode {
  return props.items.map((item) => {
    return match(item)
      .with({ type: "annotations" }, () => {
        return (
          <AnnotationLayerRow
            key="annotations"
            isVisible={props.annotations?.isVisible ?? true}
            isSelected={props.isAnnotationRowSelected}
            onSelect={props.onSelectAnnotationRow}
            onToggleVisible={props.onToggleAnnotationsVisible}
            onMoveByOffset={props.onMoveAnnotationsByOffset}
          />
        );
      })
      .with({ type: "layer" }, ({ layer }) => {
        return _renderLayerRow({ layer, props });
      })
      .exhaustive();
  });
}
