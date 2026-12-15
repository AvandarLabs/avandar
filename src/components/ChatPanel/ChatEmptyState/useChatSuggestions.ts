import { isDefined } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { match } from "ts-pattern";
import { ChatSuggestionColumnPicker } from "./ChatSuggestionColumnPicker/ChatSuggestionColumnPicker";
import { getCachedDatasetColumnSummaries } from "./getCachedDatasetColumnSummaries";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";
import type { I18n } from "@lingui/core";
import type { QueryClient } from "@tanstack/react-query";

type SuggestionTarget = Pick<Dataset.T, "name"> & {
  datasetId: Dataset.Id;
};

type BuildDashboardSuggestionsOptions = {
  cachedSummaries: ReadonlyMap<string, ColumnSummary>;
  columns: readonly DatasetColumn.T[];
  datasetName: string;
  i18n: I18n;
};

function _buildDashboardSuggestions(
  parameters: Readonly<BuildDashboardSuggestionsOptions>,
): string[] {
  const { cachedSummaries, columns, datasetName, i18n } = parameters;
  const groupByColumn = ChatSuggestionColumnPicker.pickGroupByColumn(
    columns,
    cachedSummaries,
  );
  return [
    groupByColumn
      ? i18n._(
          msg`Add a bar chart of ${datasetName} grouped by ${groupByColumn}`,
        )
      : i18n._(msg`Add a bar chart of row counts in ${datasetName}`),
    i18n._(msg`Add a line chart showing trends in ${datasetName} over time`),
    i18n._(msg`Add a table of the top 10 rows of ${datasetName}`),
  ];
}

type BuildMeasureSuggestionsOptions = {
  cachedSummaries: ReadonlyMap<string, ColumnSummary>;
  columns: readonly DatasetColumn.T[];
  datasetName: string;
  i18n: I18n;
};

/**
 * Suggestions for a dataset that counts something over time, such as "Show
 * total daily_new_deaths by month in long-us-deaths.csv". Undefined when the
 * dataset has no measure column or no date column.
 */
function _buildMeasureSuggestions(
  parameters: Readonly<BuildMeasureSuggestionsOptions>,
): string[] | undefined {
  const { cachedSummaries, columns, datasetName, i18n } = parameters;
  const groupByColumn = ChatSuggestionColumnPicker.pickGroupByColumn(
    columns,
    cachedSummaries,
  );
  const measureColumn = ChatSuggestionColumnPicker.pickMeasureColumn(columns);
  const dateColumn = ChatSuggestionColumnPicker.pickDateColumn(columns);
  if (!measureColumn || !dateColumn) {
    return undefined;
  }
  return [
    i18n._(msg`Show total ${measureColumn} by month in ${datasetName}`),
    groupByColumn
      ? i18n._(
          msg`Which ${groupByColumn} has the highest total ${measureColumn}?`,
        )
      : undefined,
    i18n._(msg`Show the first 20 rows of ${datasetName}`),
  ].filter(isDefined);
}

type BuildFallbackDataExplorerSuggestionsOptions = {
  cachedSummaries: ReadonlyMap<string, ColumnSummary>;
  columns: readonly DatasetColumn.T[];
  datasetName: string;
  i18n: I18n;
};

function _buildFallbackDataExplorerSuggestions(
  parameters: Readonly<BuildFallbackDataExplorerSuggestionsOptions>,
): string[] {
  const { cachedSummaries, columns, datasetName, i18n } = parameters;
  const groupByColumn = ChatSuggestionColumnPicker.pickGroupByColumn(
    columns,
    cachedSummaries,
  );
  const averageColumn = ChatSuggestionColumnPicker.pickAverageColumn(columns);
  const secondGroupByColumn =
    !averageColumn && groupByColumn
      ? ChatSuggestionColumnPicker.pickGroupByColumn(columns, cachedSummaries, {
          excludeColumnNames: [groupByColumn],
        })
      : undefined;

  return [
    i18n._(msg`Show the first 20 rows of ${datasetName}`),
    groupByColumn
      ? i18n._(msg`Count rows in ${datasetName} by ${groupByColumn}`)
      : i18n._(msg`Count how many rows there are in ${datasetName}`),
    averageColumn
      ? i18n._(msg`What is the average ${averageColumn} in ${datasetName}?`)
      : secondGroupByColumn
        ? i18n._(msg`Count rows in ${datasetName} by ${secondGroupByColumn}`)
        : groupByColumn
          ? i18n._(
              msg`What are the distinct values of ${groupByColumn} in ${datasetName}?`,
            )
          : undefined,
  ].filter(isDefined);
}

/**
 * Data Explorer starter prompts: questions about the dataset's measure over
 * time when it has one, otherwise row counts and breakdowns.
 */
function _buildDataExplorerSuggestions(
  parameters: Parameters<typeof _buildMeasureSuggestions>[0],
): string[] {
  return (
    _buildMeasureSuggestions(parameters) ??
    _buildFallbackDataExplorerSuggestions(parameters)
  );
}

type UseChatSuggestionsOptions = {
  app: ChatPageContext.ChatApp;
  columns: readonly DatasetColumn.T[] | undefined;
  queryClient: QueryClient;
  suggestionTarget: SuggestionTarget | undefined;
  workspaceId: Workspace.Id;
};

/** Builds starter prompts for the active chat application and dataset. */
export function useChatSuggestions(
  parameters: Readonly<UseChatSuggestionsOptions>,
): string[] {
  const {
    app,
    columns = [],
    queryClient,
    suggestionTarget,
    workspaceId,
  } = parameters;
  const { t, i18n } = useLingui();

  return useMemo(
    function buildChatSuggestions() {
      const datasetName = suggestionTarget?.name ?? t`your dataset`;
      const cachedSummaries = suggestionTarget
        ? getCachedDatasetColumnSummaries({
            queryClient,
            datasetId: suggestionTarget.datasetId,
            workspaceId,
            columns,
          })
        : new Map<string, ColumnSummary>();
      const sharedParameters = { cachedSummaries, columns, datasetName, i18n };

      return match(app)
        .with("dashboards", () => {
          return _buildDashboardSuggestions(sharedParameters);
        })
        .with("data-explorer", () => {
          return _buildDataExplorerSuggestions(sharedParameters);
        })
        .with("data-sources", "other", "case-manager", () => {
          return [];
        })
        .exhaustive();
    },
    [app, columns, i18n, queryClient, suggestionTarget, t, workspaceId],
  );
}
