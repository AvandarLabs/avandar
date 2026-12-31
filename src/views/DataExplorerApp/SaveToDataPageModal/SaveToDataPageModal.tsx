import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { SaveToDataPageCreateMode } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageCreateMode";
import { SaveToDataPageListMode } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageListMode";
import { useSaveToDataPageModal } from "@/views/DataExplorerApp/SaveToDataPageModal/useSaveToDataPageModal";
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
   * Skip list mode even when data pages already exist. The first-data-page
   * tour's last tooltip is the create button, which is not mounted in list
   * mode.
   */
  forceCreateMode?: boolean;
};

/**
 * Modal that saves the Data Explorer's current visualization to a data page.
 *
 * When the user already has data pages, the modal opens in `"list"` mode so
 * they can pick a target; when they have none (or click "Create new"), it
 * switches to `"create"` mode so they can name and create one inline. In
 * both cases the resulting data page ends with a freshly built `DataViz`
 * block whose props mirror the explorer's `rawSql`, prompt, and viz config.
 *
 * Each mode's UI lives in its own sub-component
 * (`SaveToDataPageListMode`, `SaveToDataPageCreateMode`); this component
 * delegates state, queries, and mutations to `useSaveToDataPageModal`.
 */
export function SaveToDataPageModal(props: Props): JSX.Element {
  const { t } = useLingui();
  const state = useSaveToDataPageModal({
    ...props,
    forceCreateMode: props.forceCreateMode ?? false,
  });

  return (
    <Stack
      gap="md"
      {...NuxAnchors.props(NuxAnchors.ids.explorerSaveToDataPageModal)}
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
        <SaveToDataPageListMode
          dataPages={state.dataPageList}
          isLoading={state.isInitialLoading}
          isSaving={state.isUpdatingDataPage}
          isDisabled={state.isMutating}
          onSwitchToCreate={state.onSwitchToCreate}
          onCancel={props.onClose}
          onSelectAndSave={state.onSaveToExisting}
        />
      ) : (
        <SaveToDataPageCreateMode
          defaultName={t`Untitled dashboard`}
          isCreating={state.isInsertingDataPage}
          isDisabled={state.isMutating}
          showEmptyStateBanner={!state.enteredFromList && !state.hasDataPages}
          onBack={state.onBackToList}
          onCancel={props.onClose}
          onSubmit={state.onCreateAndSave}
        />
      )}
    </Stack>
  );
}
