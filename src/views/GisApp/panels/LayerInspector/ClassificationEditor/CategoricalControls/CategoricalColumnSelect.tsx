import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ComboboxData } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  selectedColumnId: QueryColumn.Id;
  isPlacesLayer?: boolean;
  onLayerChange: LayerChangeHandler;
  onManualColumnSelect?: () => void;
};

function _toSelectOption(column: QueryColumn.T): {
  value: string;
  label: string;
} {
  return {
    value: column.id,
    label: QueryColumn.getDerivedColumnName(column),
  };
}

function _applyColumnSelection(
  options: Readonly<{
    nextColumnId: string | null;
    allColumns: readonly QueryColumn.T[];
    onLayerChange: LayerChangeHandler;
    onManualColumnSelect?: () => void;
  }>,
): void {
  const { nextColumnId, allColumns, onLayerChange, onManualColumnSelect } =
    options;
  if (!nextColumnId) {
    return;
  }
  const column = allColumns.find((candidate) => {
    return candidate.id === nextColumnId;
  });
  if (!column) {
    return;
  }
  onManualColumnSelect?.();
  onLayerChange((current) => {
    return MapLayerUpdates.withCategoryColumn({ layer: current, column });
  });
}

/**
 * Column picker for categorical classification, listing text columns first
 * and showing group headings only when both Text and Other groups exist.
 *
 * Rendered by `CategoricalControls` when coloring by a query column.
 */
export function CategoricalColumnSelect({
  layer,
  selectedColumnId,
  isPlacesLayer,
  onLayerChange,
  onManualColumnSelect,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { textColumns, otherColumns, allColumns } = getCategoricalLayerColumns(
    layer,
    { isPlacesLayer },
  );
  const data: ComboboxData =
    textColumns.length > 0 && otherColumns.length > 0
      ? [
          { group: t`Text`, items: textColumns.map(_toSelectOption) },
          { group: t`Other`, items: otherColumns.map(_toSelectOption) },
        ]
      : allColumns.map(_toSelectOption);

  return (
    <Select
      label={t`Column`}
      data={data}
      value={selectedColumnId}
      allowDeselect={false}
      searchable={allColumns.length > 8}
      onChange={(nextColumnId) => {
        _applyColumnSelection({
          nextColumnId,
          allColumns,
          onLayerChange,
          onManualColumnSelect,
        });
      }}
    />
  );
}
