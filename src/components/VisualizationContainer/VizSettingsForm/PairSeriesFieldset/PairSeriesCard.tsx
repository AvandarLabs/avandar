import { useLingui } from "@lingui/react/macro";
import { NumericSeriesCardShell } from "@/components/VisualizationContainer/VizSettingsForm/NumericSeriesCardShell";
import css from "@/components/VisualizationContainer/VizSettingsForm/PairSeriesFieldset/PairSeriesFieldset.module.css";
import { SeriesNumericColumnSelect } from "@/components/VisualizationContainer/VizSettingsForm/SeriesNumericColumnSelect";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaScatterSeries } from "$/models/vizs/series.types";
import type { ComboboxItem } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  numericOptions: readonly ComboboxItem[];
  scatterSeries: AvaScatterSeries;
  onPatch: (patch: Partial<AvaScatterSeries>) => void;
  onRemove: () => void;
};

/** Editable card for one (X, Y) scatter series row. */
export function PairSeriesCard({
  fields,
  numericOptions,
  scatterSeries,
  onPatch,
  onRemove,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <NumericSeriesCardShell
      label={scatterSeries.label}
      color={scatterSeries.color}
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
      <SeriesNumericColumnSelect
        label={t`X column`}
        fields={fields}
        numericOptions={numericOptions}
        value={scatterSeries.xKey}
        onChange={(xKey) => {
          onPatch({ xKey });
        }}
      />
      <SeriesNumericColumnSelect
        label={t`Y column`}
        fields={fields}
        numericOptions={numericOptions}
        value={scatterSeries.key}
        onChange={(key) => {
          onPatch({ key });
        }}
      />
    </NumericSeriesCardShell>
  );
}
