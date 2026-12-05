import { useLingui } from "@lingui/react/macro";
import css from "@/components/VisualizationContainer/VizSettingsForm/BubbleSeriesFieldset/BubbleSeriesFieldset.module.css";
import { NumericSeriesCardShell } from "@/components/VisualizationContainer/VizSettingsForm/NumericSeriesCardShell";
import { SeriesNumericColumnSelect } from "@/components/VisualizationContainer/VizSettingsForm/SeriesNumericColumnSelect";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaBubbleSeries } from "$/models/vizs/series.types";
import type { ComboboxItem } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  numericOptions: readonly ComboboxItem[];
  bubbleSeries: AvaBubbleSeries;
  onPatch: (patch: Partial<AvaBubbleSeries>) => void;
  onRemove: () => void;
};

/** Editable card for one (X, Y, Size) bubble series row. */
export function BubbleSeriesCard(props: Readonly<Props>): ReactNode {
  const { fields, numericOptions, bubbleSeries, onPatch, onRemove } = props;
  const { t } = useLingui();
  const columnPickers = [
    { key: "xKey" as const, label: t`X column`, value: bubbleSeries.xKey },
    { key: "key" as const, label: t`Y column`, value: bubbleSeries.key },
    {
      key: "sizeKey" as const,
      label: t`Size column`,
      value: bubbleSeries.sizeKey,
    },
  ];

  return (
    <NumericSeriesCardShell
      label={bubbleSeries.label}
      color={bubbleSeries.color}
      columnsClassName={css.flexFillMinW0}
      inputClassName={css.flexFill}
      onLabelChange={(label) => {
        onPatch({ label });
      }}
      onColorChange={(color) => {
        onPatch({ color });
      }}
      onRemove={onRemove}
    >
      {columnPickers.map((picker) => {
        return (
          <SeriesNumericColumnSelect
            key={picker.key}
            label={picker.label}
            fields={fields}
            numericOptions={numericOptions}
            value={picker.value}
            onChange={(columnId) => {
              onPatch({ [picker.key]: columnId });
            }}
          />
        );
      })}
    </NumericSeriesCardShell>
  );
}
