import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { SaveToDashboardCreateMode } from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardCreateMode";
import { SaveToDashboardListMode } from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardListMode";
import { useSaveToDashboardModal } from "@/views/DataExplorerApp/SaveToDashboardModal/useSaveToDashboardModal";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type {
  AvaVizConfig,
  VizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types";

type Props = {
  columnBindings: QueryResultColumnBindingRegistry;
  rawSql: string;
  prompt: string | undefined;
  vizType: VizType;
  vizConfig: AvaVizConfig;
  workspaceSlug: string;
  onClose: () => void;
  /**
   * Skip list mode even when dashboards already exist. The first-dashboard
   * tour's last tooltip is the create button, which is not mounted in list
   * mode.
   */
  forceCreateMode?: boolean;
};

/**
 * Modal that saves the Data Explorer's current visualization to a dashboard.
 *
 * When the user already has dashboards, the modal opens in `"list"` mode so
 * they can pick a target; when they have none (or click "Create new"), it
 * switches to `"create"` mode so they can name and create one inline. In
 * both cases the resulting dashboard ends with a freshly built `DataViz`
 * block whose props mirror the explorer's `rawSql`, prompt, and viz config.
 *
 * Each mode's UI lives in its own sub-component
 * (`SaveToDashboardListMode`, `SaveToDashboardCreateMode`); this component
 * delegates state, queries, and mutations to `useSaveToDashboardModal`.
 */
export function SaveToDashboardModal(props: Props): JSX.Element {
  const { t } = useLingui();
  const state = useSaveToDashboardModal({
    ...props,
    forceCreateMode: props.forceCreateMode ?? false,
  });

  return (
    <Stack
      gap="md"
      {...NuxAnchors.props(NuxAnchors.ids.explorerSaveToDashboardModal)}
    >
      <Stack gap={2}>
        <Title order={4}>
          <Trans>Save to dashboard</Trans>
        </Title>
        <Text c="dimmed" size="sm">
          {state.mode === "list"
            ? t`Pick a dashboard, or create a new one.`
            : t`We'll add this visualization to your new dashboard.`}
        </Text>
      </Stack>
      {state.mode === "list" ? (
        <SaveToDashboardListMode
          dashboards={state.dashboardList}
          isLoading={state.isInitialLoading}
          isSaving={state.isUpdatingDashboard}
          isDisabled={state.isMutating}
          onSwitchToCreate={state.onSwitchToCreate}
          onCancel={props.onClose}
          onSelectAndSave={state.onSaveToExisting}
        />
      ) : (
        <SaveToDashboardCreateMode
          defaultName={t`Untitled dashboard`}
          isCreating={state.isInsertingDashboard}
          isDisabled={state.isMutating}
          showEmptyStateBanner={!state.enteredFromList && !state.hasDashboards}
          onBack={state.onBackToList}
          onCancel={props.onClose}
          onSubmit={state.onCreateAndSave}
        />
      )}
    </Stack>
  );
}
