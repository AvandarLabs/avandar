import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { isAutomaticClassificationMethod } from "$/models/AvaMap/MapLayer/MapLayer";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { GraduatedClassCountControl } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/GraduatedControls/GraduatedClassCountControl";
import { HighlightValuesBelowInput } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/GraduatedControls/HighlightValuesBelowInput";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type GraduatedColor = Extract<MapLayer.Color, { type: "graduated" }>;

type Props = {
  layer: MapLayer.T;
  color: GraduatedColor;
  classCount: number;
  manualBreaks: readonly number[];
  classifiedValueDomain: readonly [number, number] | undefined;
  onLayerChange: LayerChangeHandler;
};

type ApplyClassificationMethodOptions = {
  color: GraduatedColor;
  method: string;
  classCount: number;
  manualBreaks: readonly number[];
  onLayerChange: LayerChangeHandler;
};

function _applyClassificationMethod(
  options: ApplyClassificationMethodOptions,
): void {
  const { color, method, classCount, manualBreaks, onLayerChange } = options;
  if (method === "manual") {
    onLayerChange((current) => {
      return MapLayerUpdates.withLayerColor({
        layer: current,
        color: {
          ...color,
          classification: { method, breaks: manualBreaks },
        },
      });
    });
    return;
  }
  if (!isAutomaticClassificationMethod(method)) {
    return;
  }
  onLayerChange((current) => {
    return MapLayerUpdates.withLayerColor({
      layer: current,
      color: {
        ...color,
        classification: { method, classCount },
      },
    });
  });
}

function useClassificationMethodOptions(): Array<{
  value: string;
  label: string;
}> {
  const { t } = useLingui();
  return [
    { value: "quantile", label: t`Quantile` },
    { value: "equalInterval", label: t`Equal interval` },
    { value: "jenks", label: t`Natural breaks` },
    { value: "standardDeviation", label: t`Standard deviation` },
    { value: "manual", label: t`Manual` },
  ];
}

/** Edits the classification method and class count or manual breaks. */
export function GraduatedMethodControls({
  layer,
  color,
  classCount,
  manualBreaks,
  classifiedValueDomain,
  onLayerChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const methodOptions = useClassificationMethodOptions();
  return (
    <>
      <Select
        label={t`Method`}
        data={methodOptions}
        value={color.classification.method}
        allowDeselect={false}
        onChange={(method) => {
          if (method) {
            _applyClassificationMethod({
              color,
              method,
              classCount,
              manualBreaks,
              onLayerChange,
            });
          }
        }}
      />
      <HighlightValuesBelowInput
        classifiedValueDomain={classifiedValueDomain}
        onLayerChange={onLayerChange}
      />
      <GraduatedClassCountControl
        layer={layer}
        color={color}
        onLayerChange={onLayerChange}
      />
    </>
  );
}
