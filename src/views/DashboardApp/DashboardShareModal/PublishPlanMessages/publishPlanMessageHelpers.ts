import { prop } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { match } from "ts-pattern";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { I18n } from "@lingui/core";

/** The chart's question or the localized name of a chart without a question. */
export function publishChartName(name: string | undefined, i18n: I18n): string {
  return name ?? i18n._(msg`Untitled chart`);
}

/** Localized names joined for display in a publication message. */
export function formatPublishNameList(
  names: readonly string[],
  locale: string,
): string {
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(names);
}

function _getMapHeldBackMessages({
  blocker,
  i18n,
}: Readonly<{
  blocker: Readonly<
    Extract<PublishBlocker, { kind: "map_shows_held_back_data" }>
  >;
  i18n: I18n;
}>): string[] {
  const { datasetName, mapName } = blocker;
  const reason = match(blocker)
    .with({ reason: "rows" }, () => {
      return i18n._(
        msg`The map "${mapName}" reads "${datasetName}", and maps don't use the filters you added to it.`,
      );
    })
    .with({ reason: "columns" }, ({ columnNames }) => {
      const columns = formatPublishNameList(columnNames, i18n.locale);
      return i18n._(
        msg`The map "${mapName}" shows ${columns} from "${datasetName}", which you chose not to publish.`,
      );
    })
    .with({ reason: "unknown" }, () => {
      return i18n._(
        msg`We couldn't check what the map "${mapName}" shows from "${datasetName}".`,
      );
    })
    .exhaustive();
  return [
    reason,
    i18n._(
      msg`Let the map use a dataset that holds only what may be public, take it off this dashboard, or change what you publish from "${datasetName}".`,
    ),
  ];
}

function _getDerivedDatasetBlockerMessage({
  blocker,
  i18n,
}: Readonly<{
  blocker: Extract<PublishBlocker, { kind: "derived_dataset_needs_choice" }>;
  i18n: I18n;
}>): string[] {
  const { datasetName } = blocker;
  const sources = formatPublishNameList(
    blocker.limitedSources.map(prop("datasetName")),
    i18n.locale,
  );
  return [
    i18n._(
      msg`"${datasetName}" uses ${sources}. Under "Advanced options", choose Whole dataset or Custom selection for "${datasetName}".`,
    ),
  ];
}

/** Sentences explaining a restriction for the dialog or a publish error. */
export function publishBlockerMessages(
  blocker: Readonly<PublishBlocker>,
  i18n: I18n,
): string[] {
  const { datasetName } = blocker;
  return match(blocker)
    .with({ kind: "derived_dataset_needs_choice" }, (value) => {
      return _getDerivedDatasetBlockerMessage({ blocker: value, i18n });
    })
    .with({ kind: "missing_columns" }, ({ columnNames }) => {
      const columns = formatPublishNameList(columnNames, i18n.locale);
      return [
        i18n._(
          msg`"${datasetName}" no longer has ${columns}. Under "Advanced options", choose again what to publish.`,
        ),
      ];
    })
    .with({ kind: "no_columns_selected" }, () => {
      return [
        i18n._(
          msg`Choose at least one column to publish from "${datasetName}".`,
        ),
      ];
    })
    .with({ kind: "incomplete_row_filter" }, ({ columnName }) => {
      return [
        i18n._(
          msg`Finish or remove the filter on "${columnName}" in "${datasetName}".`,
        ),
      ];
    })
    .with({ kind: "missing_chart_columns" }, ({ chartNames }) => {
      return chartNames.map((name) => {
        const chartName = publishChartName(name, i18n);
        return i18n._(
          msg`"${chartName}" reads columns that "${datasetName}" no longer has. Fix the chart or remove it.`,
        );
      });
    })
    .with({ kind: "map_shows_held_back_data" }, (value) => {
      return _getMapHeldBackMessages({ blocker: value, i18n });
    })
    .exhaustive();
}
