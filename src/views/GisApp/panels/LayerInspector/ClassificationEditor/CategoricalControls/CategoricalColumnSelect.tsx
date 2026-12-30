import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getCategoricalColumnsFromLayer } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalColumnsFromLayer/getCategoricalColumnsFromLayer";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ComboboxData } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  selectedColumnId: QueryColumn.Id;
  isPlacesLayer?: boolean;
  /** Called with the picked column, including the one already shown. */
  onColumnChange: (column: QueryColumn.T) => void;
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
  onColumnChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { textColumns, otherColumns, allColumns } =
    getCategoricalColumnsFromLayer(layer, { isPlacesLayer });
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
      // Not `onChange`, which stays silent when the shown option is picked.
      // Picking a suggested column confirms it, so that must be reported.
      onOptionSubmit={(nextColumnId) => {
        const column = allColumns.find((candidate) => {
          return candidate.id === nextColumnId;
        });
        if (column) {
          onColumnChange(column);
        }
      }}
    />
  );
}
