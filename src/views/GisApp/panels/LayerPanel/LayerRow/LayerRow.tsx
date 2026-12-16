import { useSortable } from "@dnd-kit/react/sortable";
import { getFeatureListAccessFromMapLayer } from "@/clients/maps/MapLayerFeatureList/getFeatureListAccessFromMapLayer/getFeatureListAccessFromMapLayer";
import { LayerActionsMenu } from "@/views/GisApp/panels/LayerPanel/LayerActionsMenu/LayerActionsMenu";
import css from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerRow.module.css";
import { LayerRowDragHandle } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerRowDragHandle/LayerRowDragHandle";
import { LayerRowInstructions } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerRowInstructions/LayerRowInstructions";
import { LayerRowSelection } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerRowSelection/LayerRowSelection";
import { LayerVisibilityButton } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerVisibilityButton";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { MapLayerViewState } from "@/views/GisApp/layers/MapLayerViewState.types";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  viewState: MapLayerViewState;
  isSelected: boolean;
  rowIndex: number;
  onSelect: () => void;
  onToggleVisible: () => void;
  onMoveByOffset: (offset: -1 | 1) => void;
  onRename: () => void;
  onDuplicate: () => void;
  onZoomToLayer: () => void;
  onDelete: () => void;
  onOpenFeatureList?: () => void;
};

function _getOpenFeatureListHandler({
  layer,
  onOpenFeatureList,
}: Readonly<{
  layer: MapLayer.T;
  onOpenFeatureList: (() => void) | undefined;
}>): (() => void) | undefined {
  return getFeatureListAccessFromMapLayer(layer) === "unavailable"
    ? undefined
    : onOpenFeatureList;
}

/** Renders the selection, visibility, drag, status, and action controls. */
export function LayerRow(props: Readonly<Props>): ReactNode {
  const { layer, viewState, isSelected, rowIndex, onOpenFeatureList } = props;
  const dragId = `layer-${layer.id}-drag-instructions`;
  const keyboardMoveId = `layer-${layer.id}-keyboard-move-instructions`;
  const sortable = useSortable({ id: layer.id, index: rowIndex });
  const openList = _getOpenFeatureListHandler({ layer, onOpenFeatureList });
  return (
    <li ref={sortable.ref}>
      <div
        className={css.layerRow}
        data-selected={isSelected}
        data-dragging={sortable.isDragging}
        data-hidden={!layer.isVisible}
      >
        <LayerRowDragHandle
          dragHandleRef={sortable.handleRef}
          instructionsId={dragId}
          layerName={layer.name}
        />
        <LayerVisibilityButton
          layerName={layer.name}
          isVisible={layer.isVisible}
          onClick={props.onToggleVisible}
        />
        <LayerRowSelection
          layer={layer}
          viewState={viewState}
          isSelected={isSelected}
          instructionsId={keyboardMoveId}
          onSelect={props.onSelect}
          onMoveByOffset={props.onMoveByOffset}
        />
        <LayerActionsMenu
          layerName={layer.name}
          onRename={props.onRename}
          onDuplicate={props.onDuplicate}
          onZoomToLayer={props.onZoomToLayer}
          onDelete={props.onDelete}
          onOpenFeatureList={openList}
        />
        <LayerRowInstructions dragId={dragId} keyboardMoveId={keyboardMoveId} />
      </div>
    </li>
  );
}
