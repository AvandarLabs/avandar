import { useLingui } from "@lingui/react/macro";
import { useCallback } from "react";
import { NumericSeriesFieldsetShell } from "@/components/VisualizationContainer/VizSettingsForm/NumericSeriesFieldsetShell";
import { PairSeriesCard } from "@/components/VisualizationContainer/VizSettingsForm/PairSeriesFieldset/PairSeriesCard";
import css from "@/components/VisualizationContainer/VizSettingsForm/PairSeriesFieldset/PairSeriesFieldset.module.css";
import { useNumericSeriesFieldset } from "@/components/VisualizationContainer/VizSettingsForm/useNumericSeriesFieldset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaScatterSeries } from "$/models/vizs/series.types";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  series: readonly AvaScatterSeries[];
  onChange: (nextSeriesList: AvaScatterSeries[]) => void;

  /** How the setting groups are arranged. Defaults to a vertical stack. */
  layout?: SettingsColumnsLayout;
};

function _getScatterSeriesIdentity(item: AvaScatterSeries): string {
  return `${item.key}-${item.xKey}`;
}

function _createNextScatterSeries(
  numericFields: readonly QueryResult.ColumnWithId[],
): AvaScatterSeries | undefined {
  const xField = numericFields[0];
  if (xField === undefined) {
    return undefined;
  }
  const yField = numericFields[1] ?? xField;
  return { xKey: xField.id, key: yField.id };
}

/**
 * Fieldset for managing a list of scatter series. Each row has an X column
 * picker, a Y column picker, an optional label input, a color swatch, and a
 * remove button.
 */
export function PairSeriesFieldset(props: Props): JSX.Element {
  const { fields, series, onChange, layout = "stacked" } = props;
  const { t } = useLingui();
  const fieldset = useNumericSeriesFieldset({
    fields,
    series,
    getIdentity: _getScatterSeriesIdentity,
    onChange,
  });
  const addSeries = useCallback(() => {
    const nextSeries = _createNextScatterSeries(fieldset.numericFields);
    if (nextSeries) {
      onChange([...series, nextSeries]);
    }
  }, [fieldset.numericFields, series, onChange]);

  return (
    <NumericSeriesFieldsetShell
      layout={layout}
      help={t`Each series is one (X, Y) cloud of points. Add more to compare multiple metric pairs on the same chart.`}
      helpClassName={css.helpCursor}
      isAddDisabled={fieldset.numericFields.length === 0}
      onAdd={addSeries}
    >
      {series.map((scatterSeries, idx) => {
        return (
          <PairSeriesCard
            key={fieldset.seriesRowKeys[idx]}
            fields={fields}
            numericOptions={fieldset.numericOptions}
            scatterSeries={scatterSeries}
            onPatch={(patch) => {
              fieldset.updateAt(idx, patch);
            }}
            onRemove={() => {
              fieldset.removeAt(idx);
            }}
          />
        );
      })}
    </NumericSeriesFieldsetShell>
  );
}
