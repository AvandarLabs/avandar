import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ManualQueryTabPanel } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/ManualQueryTabPanel";
import { PromptTabPanel } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/PromptTabPanel";
import { SqlTabPanel } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/SqlTabPanel";
import { useDashboardManualQueryState } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/useDashboardManualQueryState/useDashboardManualQueryState";
import { useNLPQuery } from "@/views/DataExplorerApp/QueryForm/useNLPQuery";
import type { AvaPageFieldProps } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

/** Public type for nl query. */
export type NLQuery = {
  prompt: string;
  rawSql: string;
  /** A chart's settings keep only its current query. */
  generations: readonly never[];
};

type Props = AvaPageFieldProps<NLQuery>;

type NLQueryFieldState = {
  isRunningQuery: boolean;
  manualState: ReturnType<typeof useDashboardManualQueryState>;
  onSubmitPrompt: (promptStr: string) => void;
  onSubmitSql: (nextSql: string) => void;
};

function useNLQueryFieldState({ value, onChange }: Props): NLQueryFieldState {
  const workspace = useCurrentWorkspace();
  const [generateAndRunQuery, isRunningQuery] = useNLPQuery({
    workspaceId: workspace.id,
    onSuccess: (sql) => {
      onChange({ ...value, rawSql: sql });
    },
  });
  const onSubmitSql = (nextSql: string): void => {
    onChange({ ...value, rawSql: nextSql });
  };
  const manualState = useDashboardManualQueryState({
    rawSql: value.rawSql,
    onRawSqlChange: onSubmitSql,
  });
  const onSubmitPrompt = (promptStr: string): void => {
    onChange({ ...value, prompt: promptStr });
    if (promptStr) {
      generateAndRunQuery({ prompt: promptStr });
    }
  };
  return { isRunningQuery, manualState, onSubmitPrompt, onSubmitSql };
}

/** Edits a visualization query through prompt, structured, and SQL tabs. */
export function NLQueryPField(props: Props): ReactElement {
  const { t } = useLingui();
  const state = useNLQueryFieldState(props);

  return (
    <Tabs
      indicatorVariant="floating"
      tabIds={["prompt", "manual-query", "sql"] as const}
      renderTabHeader={{
        prompt: t`Prompt`,
        "manual-query": t`Manual`,
        sql: t`SQL`,
      }}
      px="xs"
      py="sm"
      renderTabPanel={{
        prompt: () => {
          return (
            <PromptTabPanel
              prompt={props.value.prompt}
              isRunningQuery={state.isRunningQuery}
              onSubmitPrompt={state.onSubmitPrompt}
            />
          );
        },
        "manual-query": () => {
          return <ManualQueryTabPanel manualState={state.manualState} />;
        },
        sql: () => {
          return (
            <SqlTabPanel
              rawSql={props.value.rawSql}
              isStructuredQueryInSync={
                state.manualState.isStructuredQueryInSync
              }
              sqlSyncWarnings={state.manualState.sqlSyncWarnings}
              onSubmitSql={state.onSubmitSql}
            />
          );
        },
      }}
    />
  );
}
