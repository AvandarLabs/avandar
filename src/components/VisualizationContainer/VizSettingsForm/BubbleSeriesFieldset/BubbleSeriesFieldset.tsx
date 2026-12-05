import { useLingui } from "@lingui/react/macro";
import { useCallback } from "react";
import { BubbleSeriesCard } from "@/components/VisualizationContainer/VizSettingsForm/BubbleSeriesFieldset/BubbleSeriesCard";
import css from "@/components/VisualizationContainer/VizSettingsForm/BubbleSeriesFieldset/BubbleSeriesFieldset.module.css";
import { NumericSeriesFieldsetShell } from "@/components/VisualizationContainer/VizSettingsForm/NumericSeriesFieldsetShell";
import { useNumericSeriesFieldset } from "@/components/VisualizationContainer/VizSettingsForm/useNumericSeriesFieldset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaBubbleSeries } from "$/models/vizs/series.types";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  series: readonly AvaBubbleSeries[];
  onChange: (nextSeriesList: AvaBubbleSeries[]) => void;

  /** How the setting groups are arranged. Defaults to a vertical stack. */
  layout?: SettingsColumnsLayout;
};

function _getBubbleSeriesIdentity(item: AvaBubbleSeries): string {
  return `${item.key}-${item.xKey}-${item.sizeKey}`;
}

function _createNextBubbleSeries(
  numericFields: readonly QueryResult.ColumnWithId[],
): AvaBubbleSeries | undefined {
  const xField = numericFields[0];
  if (xField === undefined) {
    return undefined;
  }
  const yField = numericFields[1] ?? xField;
  const sizeField = numericFields[2] ?? yField;
  return { xKey: xField.id, key: yField.id, sizeKey: sizeField.id };
}

/**
 * Fieldset for managing a list of bubble series. Each row has X, Y, and Size
 * column pickers, an optional label input, a color swatch, and a remove button.
 */
export function BubbleSeriesFieldset(props: Props): JSX.Element {
  const { fields, series, onChange, layout = "stacked" } = props;
  const { t } = useLingui();
  const fieldset = useNumericSeriesFieldset({
    fields,
    series,
    getIdentity: _getBubbleSeriesIdentity,
    onChange,
  });
  const addSeries = useCallback(() => {
    const nextSeries = _createNextBubbleSeries(fieldset.numericFields);
    if (nextSeries) {
      onChange([...series, nextSeries]);
    }
  }, [fieldset.numericFields, series, onChange]);

  return (
    <NumericSeriesFieldsetShell
      layout={layout}
      help={t`Each series is one cloud of bubbles. The size column determines bubble radius.`}
      helpClassName={css.helpCursor}
      isAddDisabled={fieldset.numericFields.length === 0}
      onAdd={addSeries}
    >
      {series.map((bubbleSeries, idx) => {
        return (
          <BubbleSeriesCard
            key={fieldset.seriesRowKeys[idx]}
            fields={fields}
            numericOptions={fieldset.numericOptions}
            bubbleSeries={bubbleSeries}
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
