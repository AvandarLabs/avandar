import { useLingui } from "@lingui/react/macro";
import { Switch, TextInput } from "@mantine/core";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { BufferDistanceInput } from "@/views/GisApp/panels/LayerInspector/DataSection/BufferOfLayerFields/BufferDistanceInput";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  sourceName: string;
  onLayerChange: LayerChangeHandler;
};

function _bindBufferDissolve({
  onLayerChange,
  dissolve,
}: Readonly<{
  onLayerChange: LayerChangeHandler;
  dissolve: boolean;
}>): void {
  onLayerChange((current) => {
    return MapLayerUpdates.withBufferDissolve({ layer: current, dissolve });
  });
}

/** Inspector fields for a buffer-of-layer binding. */
export function BufferOfLayerFields({
  layer,
  sourceName,
  onLayerChange,
}: Props): ReactNode {
  const { t } = useLingui();
  const binding = layer.geoBinding;
  if (binding?.type !== "bufferOfLayer") {
    return null;
  }
  return (
    <>
      <TextInput label={t`Source`} value={sourceName} readOnly />
      <BufferDistanceInput binding={binding} onLayerChange={onLayerChange} />
      <Switch
        label={t`Dissolve`}
        checked={binding.dissolve}
        onChange={(event) => {
          _bindBufferDissolve({
            onLayerChange,
            dissolve: event.currentTarget.checked,
          });
        }}
      />
    </>
  );
}
