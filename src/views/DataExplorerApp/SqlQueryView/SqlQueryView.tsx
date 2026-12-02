import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useMemo, useState } from "react";
import { formatSqlForDisplay } from "@/components/sql/sql-helpers/formatSqlForDisplay/formatSqlForDisplay";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { useSqlToStructuredQuery } from "@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery";
import { SqlQueryEditorSection } from "@/views/DataExplorerApp/SqlQueryView/SqlQueryEditorSection";
import { SqlQueryViewLayout } from "@/views/DataExplorerApp/SqlQueryView/SqlQueryViewLayout";
import { SqlSyncWarningNotes } from "@/views/DataExplorerApp/SqlQueryView/SqlSyncWarningNotes";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { Dispatch, ReactNode, SetStateAction } from "react";

type Props = {
  /**
   * How the editor and its sync notes are arranged. `stacked` puts the notes
   * above the editor; `columns` puts them side by side, which is what the
   * bounded-height Data Explorer drawer wants.
   */
  layout?: SettingsColumnsLayout;
};

type SqlQueryViewState = {
  rawSql: string | undefined;
  displaySql: string;
  isEditMode: boolean;
  setIsEditMode: Dispatch<SetStateAction<boolean>>;
  hasSyncWarnings: boolean;
  sqlSyncWarnings: ReturnType<
    typeof DataExplorerStateManager.useState
  >["sqlSyncWarnings"];
  onSubmitSql: (rawValue: string) => void;
};

function useSqlQueryViewState(): SqlQueryViewState {
  const [
    { rawSql, query, isStructuredQueryInSync, sqlSyncWarnings },
    dispatch,
  ] = DataExplorerStateManager.useContext();
  const [isEditMode, setIsEditMode] = useState(false);
  const { parseSql } = useSqlToStructuredQuery();
  const displaySql = useMemo(() => {
    return formatSqlForDisplay(rawSql ?? "");
  }, [rawSql]);

  const onSubmitSql = (rawValue: string): void => {
    const trimmedValue = rawValue.trim();
    dispatch.setQueryTrigger("sql_submit");
    dispatch.setRawSql(trimmedValue);
    const mapping = parseSql({ sql: trimmedValue, previousQuery: query });
    dispatch.applySqlMapping({
      query: mapping.query,
      isFullyMapped: mapping.isFullyMapped,
      unmappedReasons: mapping.unmappedReasons,
    });
    setIsEditMode(false);
  };

  return {
    rawSql,
    displaySql,
    isEditMode,
    setIsEditMode,
    hasSyncWarnings: !isStructuredQueryInSync && sqlSyncWarnings.length > 0,
    sqlSyncWarnings,
    onSubmitSql,
  };
}

/**
 * Read-only view of the current SQL with an "Edit query" affordance that
 * swaps the textarea into edit mode and re-runs the query on submit. Reads
 * `rawSql` from `DataExplorerStateManager` so it stays in sync regardless of
 * whether the SQL came from the chat panel, the manual query form, or a
 * saved dataset.
 */
export function SqlQueryView({ layout = "stacked" }: Props): ReactNode {
  const state = useSqlQueryViewState();

  if (state.rawSql === undefined) {
    return (
      <Stack gap="xs" px="sm" py="sm">
        <Text size="sm" c="neutral.6">
          <Trans>
            No SQL yet. Ask Avandar a question or build a query in the Manual
            tab to generate SQL.
          </Trans>
        </Text>
      </Stack>
    );
  }

  return (
    <SqlQueryViewLayout
      layout={layout}
      hasSyncWarnings={state.hasSyncWarnings}
      syncWarningNotes={
        <SqlSyncWarningNotes syncWarnings={state.sqlSyncWarnings} />
      }
      editor={
        <SqlQueryEditorSection
          rawSql={state.rawSql}
          displaySql={state.displaySql}
          isEditMode={state.isEditMode}
          onEnterEdit={() => {
            state.setIsEditMode(true);
          }}
          onCancelEdit={() => {
            state.setIsEditMode(false);
          }}
          onSubmitSql={state.onSubmitSql}
        />
      }
    />
  );
}
